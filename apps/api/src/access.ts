import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common'
import type { CookieOptions, Request, Response } from 'express'
import { createHash, randomBytes } from 'node:crypto'
import {
  plans,
  salonSetupCookie,
  liveFeature,
  type Session,
  type PendingRegistration,
  type User,
  type Salon,
  type SalonPortal,
} from '../../../packages/contracts/index.js'
import { Database, type Query } from './database.js'
import { production } from './env.js'
import { currentPlan, scheduled, termColumns } from './salon-state.js'
import { staffSalons } from './staff-access.js'
import { id, platformDomains } from './validation.js'

const domainPlans = plans.filter((p) => liveFeature(p.id, 'domain')).map((p) => p.id)
export const domainEligible = `NOT suspended AND ${currentPlan} IN (${domainPlans.map((t) => "'" + t + "'").join(',') || 'NULL'})
  AND coalesce(next_expires_at,expires_at)>statement_timestamp()`

export const salonColumns = `id, name, slug, province, city, address, phone, ${termColumns},
  billing_version::text AS "billingRevision", billing_credit::float8 AS credit,
  CASE WHEN ${scheduled} THEN json_build_object('plan', next_plan,'startsAt',expires_at,
    'expiresAt',next_expires_at,'paymentId',next_payment_id,'amount',next_amount) END AS scheduled,
  suspended, domain, domain_status AS "domainStatus", domain_note AS "domainNote"`
export const sessionCookie = 'miray_session'
export const roleCookie = 'miray_role'
export const cookie: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' }
export const hash = (secret: string) => createHash('sha256').update(secret).digest('hex')
export const sessionHash = (req: Request, name = sessionCookie) => hash(req.cookies[name] || '')
export const hostOf = (req: Request) =>
  (req.get('x-miray-host') || req.get('host') || '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')

// Rotate login and setup credentials independently.
// Only write the cookie after the transaction commits.
export async function issueSession(
  q: Query,
  req: Request,
  identity:
    | {
        userId: string
        customer?: boolean
        tenantId?: string | null
        setup?: boolean
        chooseRole?: boolean
        providerMode?: boolean
      }
    | PendingRegistration,
) {
  const token = randomBytes(32).toString('base64url')
  const pending = 'needsSalon' in identity
  const setup = pending || identity.setup === true
  const choosing = !pending && identity.chooseRole === true
  const name = setup ? salonSetupCookie : choosing ? roleCookie : sessionCookie
  const purpose = setup ? 'setup' : choosing ? 'role' : 'login'
  const seconds = setup ? 30 * 60 : choosing ? 5 * 60 : 86400
  await q('DELETE FROM sessions WHERE host=$2 AND (expires_at<=now() OR (token_hash=$1 AND purpose=$3))', [
    sessionHash(req, name),
    hostOf(req),
    purpose,
  ])
  await q(
    `INSERT INTO sessions(token_hash,user_id,pending_phone,host,customer,tenant_id,purpose,expires_at,provider_mode)
     VALUES ($1,$2,$3,$4,$5,$6,$7,now()+$8 * interval '1 second',$9)`,
    [
      hash(token),
      pending ? null : identity.userId,
      pending ? identity.phone : null,
      hostOf(req),
      !pending && identity.customer === true,
      pending ? null : (identity.tenantId ?? null),
      purpose,
      seconds,
      !pending && identity.providerMode === true,
    ],
  )
  return (res: Response) => res.cookie(name, token, { ...cookie, maxAge: seconds * 1000 })
}

export function paymentOrigin(req: Request) {
  const host = hostOf(req)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(host) || host.endsWith('.localhost')
  if (local) {
    const port = (req.get('x-miray-host') || req.get('host'))?.match(/:(\d+)$/)?.[1] || '3000'
    return 'http://' + host + ':' + port
  }
  return 'https://' + host
}

export function adminHost(req: Request) {
  const host = hostOf(req)
  return host === 'localhost' || host === (process.env.MIRAY_ROOT_DOMAIN?.toLowerCase() || 'getmiray.ir')
}

export function salonOrigin(req: Request, slug: string) {
  const origin = new URL(paymentOrigin(req))
  const root = origin.protocol === 'http:' ? 'localhost' : process.env.MIRAY_ROOT_DOMAIN || 'getmiray.ir'
  origin.hostname = slug + '.' + root
  return origin.origin
}

export function asUser(record: Omit<User, 'isAdmin'>): User {
  return { ...record, isAdmin: record.phone === process.env.MIRAY_ADMIN_PHONE }
}

const adminOnly = () =>
  new ForbiddenException('حساب مدیر میرای برای مدیریت پلتفرم است. برای مدیریت سالن با شمارهٔ دیگری وارد شوید.')

@Injectable()
export class Access {
  constructor(@Inject(Database) private db: Database) {}

  async portal(req: Request): Promise<SalonPortal | null> {
    const host = hostOf(req)
    if (
      ['127.0.0.1', '[::1]'].includes(host) ||
      platformDomains.some((root) => host === root || host === 'www.' + root)
    )
      return null

    const root = platformDomains.find((suffix) => host.endsWith('.' + suffix))
    const slug = root && host.slice(0, -root.length - 1)
    const [salon] = slug
      ? await this.db.scoped({ slug })<SalonPortal>(
          'SELECT id, name, slug, suspended FROM salons WHERE slug=$1',
          [slug],
        )
      : await this.db.scoped({ domain: host, domainPlans: domainPlans.join(',') })<SalonPortal>(
          `SELECT id, name, slug, suspended FROM salons WHERE domain=$1 AND domain_status='active'
          AND ${domainEligible}`,
          [host],
        )
    if (!salon) throw new NotFoundException('این آدرس سالن فعال نیست.')
    return salon
  }

  async tenant(req: Request) {
    return (await this.portal(req))?.id ?? null
  }

  private async identity(req: Request, includePhotos = false) {
    const token = sessionHash(req)
    const [account] = await this.db.query<
      Omit<User, 'isAdmin'> & { customer: boolean; tenant_id: string | null; provider_mode: boolean }
    >(
      `SELECT u.id,u.name,u.phone,u.theme,s.customer,s.tenant_id,s.provider_mode${includePhotos ? ',u.avatar,u.bio,to_char(u.birth_date,\'YYYY-MM-DD\') AS "birthDate"' : ''}
       FROM users u JOIN sessions s ON s.user_id=u.id
       WHERE s.token_hash=$1 AND s.host=$2 AND s.purpose='login' AND s.expires_at>now()`,
      [token, hostOf(req)],
    )
    if (!account) throw new UnauthorizedException('دوباره وارد حساب خود شوید.')
    const { customer, tenant_id, provider_mode: providerMode, ...record } = account
    const portal = await this.portal(req)
    if (tenant_id !== (portal?.id ?? null)) throw new UnauthorizedException('دوباره وارد حساب خود شوید.')
    const user = asUser(record)
    if (!portal && !user.isAdmin) throw new UnauthorizedException('دوباره وارد حساب خود شوید.')
    return { user, tenantId: portal?.id ?? null, portal, token, customer, providerMode }
  }

  async session(req: Request, { includePhotos = false } = {}): Promise<Session> {
    const { user, tenantId, portal, token, customer, providerMode } = await this.identity(req, includePhotos)
    if (user.isAdmin && !adminHost(req)) throw adminOnly()
    if (customer) {
      if (!portal || portal.suspended || user.isAdmin)
        throw new ForbiddenException('ورود به حساب مشتری در این سالن در دسترس نیست.')
      const [membership] = await this.db.scoped({ salonId: portal.id, customerUserId: user.id })(
        'SELECT 1 FROM salon_customers WHERE salon_id=$1 AND user_id=$2',
        [portal.id, user.id],
      )
      if (!membership) throw new ForbiddenException('حساب شما در این سالن فعال نیست.')
      return { user, salons: [], tenantId, customer: portal }
    }
    if (providerMode) {
      const [salon] = await staffSalons(this.db, user.id, tenantId, includePhotos, token)
      if (salon?.staff?.kind !== 'provider' || !portal)
        throw new ForbiddenException('دسترسی خدمت‌دهندهٔ این سالن فعال نیست.')
      return {
        user,
        salons: [salon],
        tenantId,
        providerMode: true,
        workspaceOrigin: salonOrigin(req, portal.slug),
      }
    }
    const session = await this.describe(user, tenantId, includePhotos, token)
    if (portal) session.workspaceOrigin = salonOrigin(req, portal.slug)
    return session
  }

  async describe(
    account: Omit<User, 'isAdmin'>,
    tenantId: string | null,
    includePhotos = false,
    token?: string,
    acceptInvitation = true,
  ): Promise<Session> {
    const user = asUser(account)
    if (user.isAdmin) {
      // A hostname must never turn the platform administrator into a salon owner.
      if (tenantId) throw adminOnly()
      return { user, salons: [], tenantId: null }
    }
    if (!tenantId) return { user, salons: [], tenantId: null }
    const salons = await this.db.scoped({ ownerId: account.id, salonId: tenantId })<Salon>(
      `SELECT ${salonColumns}${includePhotos ? ',logo' : ''}
       FROM salons WHERE owner_id=$1 AND id=$2`,
      [account.id, tenantId],
    )
    const memberships = await staffSalons(this.db, user.id, tenantId, includePhotos, token, acceptInvitation)
    const owner = salons[0]
    if (owner) {
      if (memberships[0]?.staff?.kind === 'provider') owner.provider = memberships[0].staff
    } else salons.push(...memberships)
    if (!salons.length) throw new ForbiddenException('این شماره به مدیریت این سالن دسترسی ندارد.')
    return { user, salons, tenantId }
  }

  async setup(req: Request): Promise<User | PendingRegistration> {
    if (await this.tenant(req)) throw new ForbiddenException('از وب‌سایت میرای سالن جدید بسازید.')
    const [record] = await this.db.query<{
      id: string | null
      phone: string | null
      name: string | null
      pending: string | null
    }>(
      `SELECT u.id,u.phone,u.name,s.pending_phone AS pending FROM sessions s LEFT JOIN users u ON u.id=s.user_id
       WHERE s.token_hash=$1 AND s.host=$2 AND s.purpose='setup' AND s.expires_at>now()`,
      [sessionHash(req, salonSetupCookie), hostOf(req)],
    )
    if (!record || (record.phone ?? record.pending) === process.env.MIRAY_ADMIN_PHONE)
      throw new UnauthorizedException('برای ادامهٔ ساخت سالن، شمارهٔ موبایل را تأیید کنید.')
    if (record.pending) return { needsSalon: true, phone: record.pending }
    if (!record.id || !record.name || !record.phone)
      throw new UnauthorizedException('برای ادامهٔ ساخت سالن، شمارهٔ موبایل را تأیید کنید.')
    return asUser({ id: record.id, phone: record.phone, name: record.name })
  }

  // Authenticating a non-admin is not authorization for a salon.
  // Owner-only routes never infer ownership from the combined workspace list.
  async salonAccount(req: Request) {
    const session = await this.identity(req)
    if (session.user.isAdmin) throw adminOnly()
    if (!session.tenantId || session.customer)
      throw new ForbiddenException('برای مدیریت، از آدرس همان سالن وارد شوید.')
    return session
  }

  async own(req: Request, salonId: string) {
    const { user, tenantId, providerMode } = await this.salonAccount(req)
    if (providerMode) throw new ForbiddenException('این بخش در پنل مدیریت سالن در دسترس است.')
    const [salon] = await this.db.scoped({ ownerId: user.id, salonId: tenantId })<Salon>(
      `SELECT ${salonColumns} FROM salons WHERE id=$1 AND owner_id=$2 AND id=$3`,
      [id(salonId), user.id, tenantId],
    )
    if (!salon) throw new NotFoundException('سالن پیدا نشد.')
    return { salon, user }
  }

  async admin(req: Request, includePhotos = false) {
    const { user, tenantId } = await this.identity(req, includePhotos)
    if (tenantId || !user.isAdmin || !adminHost(req))
      throw new ForbiddenException('اجازهٔ مدیریت پلتفرم را ندارید.')
    return user
  }
}

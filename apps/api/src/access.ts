import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common'
import type { Request } from 'express'
import { createHash } from 'node:crypto'
import { plans, liveFeature, type Session, type User, type Salon } from '../../../packages/contracts/index.js'
import { Database } from './database.js'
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
export const hash = (secret: string) => createHash('sha256').update(secret).digest('hex')
export const sessionHash = (req: Request) => hash(req.cookies[sessionCookie] || '')
export const hostOf = (req: Request) =>
  (req.get('x-miray-host') || req.get('host') || '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')

// Customer links always use Miray's main host, including links made from a custom domain.
export function paymentOrigin(req: Request, central = false) {
  const host = hostOf(req)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(host) || host.endsWith('.localhost')
  if (local) {
    const port = (req.get('x-miray-host') || req.get('host'))?.match(/:(\d+)$/)?.[1] || '3000'
    return 'http://' + (central && host.endsWith('.localhost') ? 'localhost' : host) + ':' + port
  }
  return 'https://' + (central ? process.env.MIRAY_ROOT_DOMAIN || 'getmiray.ir' : host)
}

export function asUser(record: Omit<User, 'isAdmin'>): User {
  return { ...record, isAdmin: record.phone === process.env.MIRAY_ADMIN_PHONE }
}

const adminOnly = () =>
  new ForbiddenException('حساب مدیر میرای برای مدیریت پلتفرم است. برای مدیریت سالن با شمارهٔ دیگری وارد شوید.')

@Injectable()
export class Access {
  constructor(@Inject(Database) private db: Database) {}

  async tenant(req: Request): Promise<string | null> {
    const host = hostOf(req)
    if (
      ['127.0.0.1', '[::1]'].includes(host) ||
      platformDomains.some((root) => host === root || host === 'www.' + root)
    )
      return null

    const root = platformDomains.find((suffix) => host.endsWith('.' + suffix))
    const slug = root && host.slice(0, -root.length - 1)
    const [salon] = slug
      ? await this.db.scoped({ slug })<{ id: string }>('SELECT id FROM salons WHERE slug=$1', [slug])
      : await this.db.scoped({ domain: host, domainPlans: domainPlans.join(',') })<{ id: string }>(
          `SELECT id FROM salons WHERE domain=$1 AND domain_status='active'
          AND ${domainEligible}`,
          [host],
        )
    if (!salon) throw new NotFoundException('این آدرس سالن فعال نیست.')
    return salon.id
  }

  private async identity(req: Request, includePhotos = false) {
    const token = sessionHash(req)
    const [account] = await this.db.query<Omit<User, 'isAdmin'>>(
      `SELECT u.id,u.name,u.phone${includePhotos ? ',u.avatar' : ''}
       FROM users u JOIN sessions s ON s.user_id=u.id
       WHERE s.token_hash=$1 AND s.host=$2 AND s.expires_at>now()`,
      [token, hostOf(req)],
    )
    if (!account) throw new UnauthorizedException('دوباره وارد حساب خود شوید.')
    return { user: asUser(account), tenantId: await this.tenant(req), token }
  }

  async session(req: Request, { includePhotos = false } = {}): Promise<Session> {
    const { user, tenantId, token } = await this.identity(req, includePhotos)
    return this.describe(user, tenantId, includePhotos, token)
  }

  async describe(
    account: Omit<User, 'isAdmin'>,
    tenantId: string | null,
    includePhotos = false,
    token?: string,
  ): Promise<Session> {
    const user = asUser(account)
    if (user.isAdmin) {
      // A hostname must never turn the platform administrator into a salon owner.
      if (tenantId) throw adminOnly()
      return { user, salons: [], tenantId: null }
    }
    const salons = await this.db.scoped({ ownerId: account.id, salonId: tenantId })<Salon>(
      `SELECT ${salonColumns}${includePhotos ? ',logo' : ''}
       FROM salons WHERE owner_id=$1 AND ($2::uuid IS NULL OR id=$2) ORDER BY created_at DESC`,
      [account.id, tenantId],
    )
    if (!tenantId || !salons.length) {
      salons.push(...(await staffSalons(this.db, user.id, tenantId, includePhotos, token)))
    }
    if (tenantId && !salons.length) throw new ForbiddenException('این شماره به مدیریت این سالن دسترسی ندارد.')
    return { user, salons, tenantId }
  }

  // Authenticating a non-admin is not authorization for a salon.
  // Owner-only routes never infer ownership from the combined workspace list.
  async salonAccount(req: Request) {
    const session = await this.identity(req)
    if (session.user.isAdmin) throw adminOnly()
    return session
  }

  async own(req: Request, salonId: string) {
    const { user, tenantId } = await this.salonAccount(req)
    const [salon] = await this.db.scoped({ ownerId: user.id, salonId: tenantId })<Salon>(
      `SELECT ${salonColumns} FROM salons WHERE id=$1 AND owner_id=$2 AND ($3::uuid IS NULL OR id=$3)`,
      [id(salonId), user.id, tenantId],
    )
    if (!salon) throw new NotFoundException('سالن پیدا نشد.')
    return { salon, user }
  }

  async admin(req: Request) {
    const { user, tenantId } = await this.identity(req)
    if (tenantId || !user.isAdmin) throw new ForbiddenException('اجازهٔ مدیریت پلتفرم را ندارید.')
    return user
  }
}

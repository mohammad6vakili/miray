import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Patch,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common'
import { randomBytes, randomUUID } from 'node:crypto'
import type { Request, Response } from 'express'
import {
  bioError,
  birthDateError,
  normalizeBio,
  salonSetupCookie,
  type AuthStart,
  type AuthState,
  type Salon,
  type SalonPortal,
  type SalonEntryRole,
  type Session,
  type User,
} from '../../../packages/contracts/index.js'
import {
  Access,
  adminHost,
  asUser,
  cookie,
  hash,
  hostOf,
  issueSession,
  roleCookie,
  salonOrigin,
  sessionCookie,
  sessionHash,
} from './access.js'
import { Database, type Query } from './database.js'
import { hashPassword, matchesPassword } from './password.js'
import { production } from './env.js'
import { thumbnail } from './thumbnail.js'
import { digits, field, fullName, phone, type Fields } from './validation.js'

type CodePurpose = 'signup' | 'reset' | 'customer'
type Account = Omit<User, 'isAdmin'> & { password_hash: string | null }

const challengeCookie = 'miray_otp'
const challengeHash = (req: Request, token: string = req.cookies[challengeCookie] || '') =>
  hash(hostOf(req) + '\n' + token)

function requireVerification() {
  if (production) throw new ServiceUnavailableException('تأیید شماره با پیامک هنوز فعال نشده است.')
}

function workspaceRoles(salon?: Salon): SalonEntryRole[] {
  if (!salon) return []
  const roles: SalonEntryRole[] = []
  if (!salon.staff) roles.push('owner')
  else if (salon.staff.kind === 'employee' || salon.staff.role !== 'member') roles.push('staff')
  if (salon.provider || salon.staff?.kind === 'provider') roles.push('provider')
  return roles
}

@Controller()
export class AuthController {
  constructor(
    @Inject(Database) private db: Database,
    @Inject(Access) private access: Access,
  ) {}

  @Post('auth/start')
  async start(
    @Body() data: Fields,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthStart> {
    const mobile = phone(data.phone)
    const portal = await this.authPortal(req, mobile)
    this.checkIntent(portal, mobile, data.intent)
    const account = await this.account(mobile)
    if (portal && (data.intent === 'entry' || data.intent === 'customer')) {
      if (data.intent === 'entry' && account && (await this.teamRoles(account, portal.id)).length)
        return { step: account.password_hash ? 'password' : 'password-setup' }
      const knownAccount =
        data.intent === 'customer' && data.fromAccount === true
          ? (
              await this.access.session(req).catch((error: unknown) => {
                if (error instanceof UnauthorizedException || error instanceof ForbiddenException) return null
                throw error
              })
            )?.user.phone === mobile
          : false
      return this.customerCode(req, res, mobile, portal, account, knownAccount)
    }
    if (account || mobile === process.env.MIRAY_ADMIN_PHONE)
      return {
        step: account && !account.password_hash && data.intent === 'setup' ? 'password-setup' : 'password',
      }
    if (portal && data.intent !== 'customer')
      throw new ForbiddenException('برای دسترسی به پنل، با مدیر سالن تماس بگیرید.')
    await this.issueCode(req, res, mobile, portal ? 'customer' : 'signup')
    return { step: 'code' }
  }

  private async account(mobile: string) {
    return (
      await this.db.query<Account>(
        'SELECT id,phone,name,avatar,theme,password_hash FROM users WHERE phone=$1',
        [mobile],
      )
    )[0]
  }

  private async teamRoles(account: Omit<User, 'isAdmin'>, salonId: string): Promise<SalonEntryRole[]> {
    let workspace: Session
    try {
      workspace = await this.access.describe(account, salonId, false, undefined, false)
    } catch (error) {
      if (error instanceof ForbiddenException) return []
      throw error
    }
    return workspaceRoles(workspace.salons[0])
  }

  private async customerCode(
    req: Request,
    res: Response,
    mobile: string,
    portal: SalonPortal,
    account?: Account,
    knownAccount = false,
  ): Promise<AuthStart> {
    if (portal.suspended) throw new ForbiddenException('ورود به حساب مشتری در این سالن در دسترس نیست.')
    const membership =
      account &&
      (
        await this.db.scoped({ salonId: portal.id, customerUserId: account.id })(
          'SELECT 1 FROM salon_customers WHERE salon_id=$1 AND user_id=$2',
          [portal.id, account.id],
        )
      )[0]
    await this.issueCode(req, res, mobile, 'customer', portal.id)
    return { step: 'code', needsName: !membership && !knownAccount, joining: !membership }
  }

  @Get('portal')
  async portal(@Req() req: Request) {
    return { salon: await this.access.portal(req) }
  }

  private async authPortal(req: Request, mobile: string) {
    const portal = await this.access.portal(req)
    if (mobile === process.env.MIRAY_ADMIN_PHONE && !adminHost(req))
      throw new ForbiddenException('برای ورود به مدیریت میرای از وب‌سایت اصلی وارد شوید.')
    return portal
  }

  private checkIntent(portal: SalonPortal | null, mobile: string, intent: unknown) {
    if (portal) {
      if (intent === 'customer' && portal.suspended)
        throw new ForbiddenException('ورود به حساب مشتری در این سالن در دسترس نیست.')
      return
    }
    const admin = mobile === process.env.MIRAY_ADMIN_PHONE
    if (intent === 'setup' && admin)
      throw new ForbiddenException('ساخت سالن با شمارهٔ مدیر میرای در دسترس نیست.')
    if (intent !== 'setup' && !admin)
      throw new ForbiddenException(
        'ورود از این صفحه برای مدیر میرای است. برای ورود به سالن، آدرس همان سالن را باز کنید.',
      )
  }

  @Post('auth/request')
  async request(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const mobile = phone(data.phone)
    const portal = await this.authPortal(req, mobile)
    this.checkIntent(portal, mobile, data.intent)
    const purpose =
      data.purpose === 'reset' ? 'reset' : portal && data.intent === 'customer' ? 'customer' : 'signup'
    if (purpose === 'reset' && portal) {
      if (data.intent === 'customer')
        throw new ForbiddenException('ورود حساب مشتری با کد پیامک انجام می‌شود.')
      await this.requireTeam(mobile, portal)
    }
    if (!portal && purpose === 'signup' && data.intent !== 'setup')
      throw new ForbiddenException('برای ثبت سالن از فرم ساخت سالن استفاده کنید.')
    if (portal && purpose === 'signup')
      throw new ForbiddenException('ساخت حساب تیم از پنل مدیر سالن انجام می‌شود.')
    await this.issueCode(req, res, mobile, purpose, portal?.id)
    return { ok: true }
  }

  private async requireTeam(mobile: string, portal: SalonPortal) {
    const account = await this.account(mobile)
    if (!account || !(await this.teamRoles(account, portal.id)).length)
      throw new ForbiddenException('بازیابی رمز برای اعضای تیم این سالن در دسترس است.')
  }

  private async issueCode(
    req: Request,
    res: Response,
    mobile: string,
    purpose: CodePurpose,
    tenantId?: string,
  ) {
    requireVerification()
    const token = randomBytes(32).toString('base64url')
    await this.db.transaction(async (q) => {
      await q('DELETE FROM otp_requests WHERE expires_at<=now() OR token_hash=$1', [challengeHash(req)])
      await q(
        `INSERT INTO otp_requests(token_hash,phone,expires_at,purpose,tenant_id) VALUES ($1,$2,now()+interval '5 minutes',$3,$4)`,
        [challengeHash(req, token), mobile, purpose, tenantId ?? null],
      )
    })
    res.cookie(challengeCookie, token, { ...cookie, maxAge: 5 * 60_000 })
  }

  private async consumeCode(
    q: Query,
    req: Request,
    mobile: string,
    code: unknown,
    purpose: CodePurpose,
    tenantId?: string,
  ) {
    if (digits(field(code, 'کد تأیید', 4)) !== '1234') throw new BadRequestException('کد تأیید درست نیست.')
    const [challenge] = await q(
      `DELETE FROM otp_requests WHERE token_hash=$1 AND phone=$2 AND purpose=$3
       AND tenant_id IS NOT DISTINCT FROM $4::uuid AND expires_at>now() RETURNING phone`,
      [challengeHash(req), mobile, purpose, tenantId ?? null],
    )
    if (!challenge) throw new BadRequestException('کد منقضی شده است. دوباره کد بگیرید.')
  }

  @Post('auth/verify')
  async verify(
    @Body() data: Fields,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthState> {
    requireVerification()
    const mobile = phone(data.phone)
    const portal = await this.authPortal(req, mobile)
    if (portal) return this.registerCustomer(req, res, data, mobile, portal)
    if (data.intent !== 'setup') throw new ForbiddenException('برای ثبت سالن از فرم ساخت سالن استفاده کنید.')
    this.checkIntent(portal, mobile, data.intent)
    const registration = { needsSalon: true, phone: mobile } as const
    const setCookie = await this.db.transaction(async (q) => {
      await this.consumeCode(q, req, mobile, data.code, 'signup')
      const [existing] = await q('SELECT 1 FROM users WHERE phone=$1', [mobile])
      if (existing || mobile === process.env.MIRAY_ADMIN_PHONE) return null
      return issueSession(q, req, registration)
    })
    res.clearCookie(challengeCookie, cookie)
    if (!setCookie)
      throw new ConflictException('این شماره حساب دارد. با رمز عبور وارد شوید یا رمز را بازیابی کنید.')
    setCookie(res)
    return registration
  }

  private async registerCustomer(
    req: Request,
    res: Response,
    data: Fields,
    mobile: string,
    portal: SalonPortal,
  ) {
    if (data.intent !== 'customer' || portal.suspended)
      throw new ForbiddenException('ثبت‌نام در این سالن در دسترس نیست.')
    const account = await this.account(mobile)
    const name = account ? account.name : fullName(data.name)
    const id = account?.id ?? randomUUID()
    const { user, setCookie } = await this.db.transaction(
      async (q) => {
        await this.consumeCode(q, req, mobile, data.code, 'customer', portal.id)
        if (!account)
          await q('INSERT INTO users(id,phone,name) VALUES ($1,$2,$3) ON CONFLICT(phone) DO NOTHING', [
            id,
            mobile,
            name,
          ])
        const [current] = await q<Omit<User, 'isAdmin'>>(
          'SELECT id,phone,name,avatar,theme FROM users WHERE phone=$1',
          [mobile],
        )
        await q("SELECT set_config('miray.scope',$1,true)", [
          JSON.stringify({ salonId: portal.id, customerUserId: current.id }),
        ])
        await this.addCustomer(q, portal.id, current.id)
        return {
          user: asUser(current),
          setCookie: await issueSession(q, req, { userId: current.id, customer: true, tenantId: portal.id }),
        }
      },
      { salonId: portal.id, customerUserId: id },
    )
    res.clearCookie(challengeCookie, cookie)
    setCookie(res)
    return { user, salons: [], tenantId: portal.id, customer: portal }
  }

  private addCustomer(q: Query, salonId: string, userId: string) {
    return q('INSERT INTO salon_customers(salon_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [
      salonId,
      userId,
    ])
  }

  @Post('auth/launch')
  async launch(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const portal = await this.access.portal(req)
    const invalid = () => new UnauthorizedException('برای ادامه، با شماره و رمز عبور وارد سالن شوید.')
    if (!portal || typeof data.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(data.token)) throw invalid()
    const token = hash(data.token)
    const setCookie = await this.db.transaction(
      async (q) => {
        // A password reset and a handoff both lock the account before issuing or revoking sessions.
        const [account] = await q(
          `SELECT u.id FROM users u JOIN salon_launches l ON l.user_id=u.id
         WHERE l.token_hash=$1 AND l.host=$2 AND l.salon_id=$3 AND l.expires_at>now() FOR UPDATE OF u`,
          [token, hostOf(req), portal.id],
        )
        if (!account) throw invalid()
        const [launch] = await q<{ user_id: string; onboarding_session: string; request_id: string | null }>(
          `UPDATE salon_launches l SET redeemed_at=now()
         WHERE token_hash=$1 AND host=$2 AND salon_id=$3 AND expires_at>now() AND redeemed_at IS NULL
         AND EXISTS (SELECT 1 FROM sessions WHERE token_hash=l.onboarding_session AND purpose='launch' AND expires_at>now())
         RETURNING user_id,onboarding_session,request_id`,
          [token, hostOf(req), portal.id],
        )
        if (!launch) throw invalid()
        if (!launch.request_id)
          await q("DELETE FROM sessions WHERE token_hash=$1 AND purpose='launch'", [
            launch.onboarding_session,
          ])
        return issueSession(q, req, { userId: launch.user_id, tenantId: portal.id })
      },
      { launchHash: token },
    )
    setCookie(res)
    return { ok: true }
  }

  @Post('auth/login')
  async login(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const mobile = phone(data.phone)
    const portal = await this.authPortal(req, mobile)
    const tenantId = portal?.id ?? null
    if (portal && data.intent === 'customer')
      throw new ForbiddenException('برای حساب مشتری با کد پیامک وارد شوید.')
    const record = await this.account(mobile)
    const invalid = () => new UnauthorizedException('شماره موبایل یا رمز عبور درست نیست.')
    if (!(await matchesPassword(data.password, record?.password_hash))) throw invalid()
    const { password_hash, ...account } = record
    this.checkIntent(portal, mobile, data.intent)
    if (portal && data.intent === 'entry') {
      const roles = await this.teamRoles(record, portal.id)
      if (!roles.length) throw new ForbiddenException('دسترسی تیم این سالن برای شما فعال نیست.')
      const setCookie = await this.db.transaction(async (q) => {
        const [current] = await q('SELECT 1 FROM users WHERE id=$1 AND password_hash=$2 FOR UPDATE', [
          account.id,
          password_hash,
        ])
        if (!current) throw invalid()
        return issueSession(q, req, { userId: account.id, tenantId, chooseRole: true })
      })
      setCookie(res)
      return { roles: portal.suspended ? roles : [...roles, 'customer'] }
    }
    const setup = !portal && data.intent === 'setup'
    const session = await this.access.describe(account, tenantId, true)
    const setCookie = await this.db.transaction(async (q) => {
      const [current] = await q('SELECT 1 FROM users WHERE id=$1 AND password_hash=$2 FOR UPDATE', [
        account.id,
        password_hash,
      ])
      if (!current) throw invalid()
      return issueSession(q, req, { userId: account.id, tenantId, setup })
    })
    setCookie(res)
    return portal ? { ...session, workspaceOrigin: salonOrigin(req, portal.slug) } : session
  }

  @Post('auth/role')
  async chooseRole(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const portal = await this.access.portal(req)
    const ticket = sessionHash(req, roleCookie)
    const host = hostOf(req)
    const expired = () => new UnauthorizedException('برای خواندن دسترسی‌ها دوباره با رمز عبور وارد شوید.')
    if (!portal) throw expired()
    const [account] = await this.db.query<Account>(
      `SELECT u.id,u.phone,u.name,u.avatar,u.theme,u.password_hash FROM sessions s JOIN users u ON u.id=s.user_id
       WHERE s.token_hash=$1 AND s.host=$2 AND s.tenant_id=$3 AND s.purpose='role' AND s.expires_at>now()`,
      [ticket, host, portal.id],
    )
    if (!account || account.phone === process.env.MIRAY_ADMIN_PHONE) throw expired()
    const roles = await this.teamRoles(account, portal.id)
    const customer = data.role === 'customer'
    if (customer ? portal.suspended || !roles.length : !roles.some((role) => role === data.role))
      throw new ForbiddenException('این نقش برای حساب شما در این سالن فعال نیست.')
    if (customer) requireVerification()
    else await this.access.describe(account, portal.id, false)

    const setCookie = await this.db.transaction(async (q) => {
      const [matched] = await q(
        `DELETE FROM sessions WHERE token_hash=$1 AND host=$2 AND tenant_id=$3 AND purpose='role' AND expires_at>now() RETURNING user_id`,
        [ticket, host, portal.id],
      )
      if (!matched) throw expired()
      if (!customer)
        return issueSession(q, req, {
          userId: account.id,
          tenantId: portal.id,
          providerMode: data.role === 'provider',
        })
    })
    res.clearCookie(roleCookie, cookie)
    if (!setCookie) return this.customerCode(req, res, account.phone, portal, account, true)
    setCookie(res)
    return { ok: true }
  }

  @Post('auth/reset')
  async reset(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    requireVerification()
    const mobile = phone(data.phone)
    const portal = await this.authPortal(req, mobile)
    this.checkIntent(portal, mobile, data.intent)
    if (portal) {
      if (data.intent === 'customer')
        throw new ForbiddenException('ورود حساب مشتری با کد پیامک انجام می‌شود.')
      await this.requireTeam(mobile, portal)
    }
    const password = await hashPassword(data.password)
    const found = await this.db.transaction(async (q) => {
      const [account] = await q<{ id: string }>('SELECT id FROM users WHERE phone=$1 FOR UPDATE', [mobile])
      await this.consumeCode(q, req, mobile, data.code, 'reset', portal?.id)
      if (!account) return false
      await q('UPDATE users SET password_hash=$1 WHERE id=$2', [password, account.id])
      await q('DELETE FROM sessions WHERE user_id=$1 OR pending_phone=$2', [account.id, mobile])
      await q("DELETE FROM otp_requests WHERE phone=$1 AND purpose='reset'", [mobile])
      return true
    })
    res.clearCookie(challengeCookie, cookie)
    if (!found) throw new BadRequestException('برای این شماره حسابی ثبت نشده است.')
    return { ok: true }
  }

  private async profileSession(req: Request) {
    const session = await this.access.session(req, { includePhotos: true })
    if (!session.tenantId && !session.user.isAdmin)
      throw new ForbiddenException('برای مدیریت حساب از آدرس سالن وارد شوید.')
    return session
  }

  @Patch('me/password')
  async changePassword(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { user, customer, tenantId, providerMode } = await this.profileSession(req)
    if (customer) throw new ForbiddenException('ورود حساب مشتری با کد پیامک انجام می‌شود.')
    const [record] = await this.db.query<{ password_hash: string | null }>(
      'SELECT password_hash FROM users WHERE id=$1',
      [user.id],
    )
    if (!(await matchesPassword(data.currentPassword, record?.password_hash)))
      throw new BadRequestException('رمز عبور فعلی درست نیست.')
    const password = await hashPassword(data.password)
    const setCookie = await this.db.transaction(async (q) => {
      const [updated] = await q(
        'UPDATE users SET password_hash=$1 WHERE id=$2 AND password_hash=$3 RETURNING id',
        [password, user.id, record.password_hash],
      )
      if (!updated) throw new ConflictException('رمز عبور تغییر کرده است. دوباره وارد شوید.')
      await q('DELETE FROM sessions WHERE user_id=$1 OR pending_phone=$2', [user.id, user.phone])
      await q("DELETE FROM otp_requests WHERE phone=$1 AND purpose='reset'", [user.phone])
      return issueSession(q, req, { userId: user.id, tenantId, providerMode })
    })
    setCookie(res)
    return { ok: true }
  }

  @Post('auth/logout')
  async logout(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const setup = data.intent === 'setup'
    const name = setup ? salonSetupCookie : sessionCookie
    await this.db.query('DELETE FROM sessions WHERE token_hash=$1 AND host=$2 AND purpose=$3', [
      sessionHash(req, name),
      hostOf(req),
      setup ? 'setup' : 'login',
    ])
    res.clearCookie(name, cookie)
    return { ok: true }
  }

  @Get('auth/setup')
  async setup(@Req() req: Request): Promise<AuthState> {
    const state = await this.access.setup(req)
    return 'needsSalon' in state ? state : this.access.describe(state, null)
  }

  @Get('me')
  async me(@Req() req: Request) {
    const session = await this.profileSession(req)
    if (!session.tenantId) return session

    if (session.customer) {
      return {
        ...session,
        entryRole: 'customer',
        alternateRoles: await this.teamRoles(session.user, session.tenantId),
      }
    }

    const salon = session.salons[0]
    const current =
      session.providerMode || (salon?.staff?.kind === 'provider' && salon.staff.role === 'member')
        ? 'provider'
        : salon?.staff
          ? 'staff'
          : 'owner'
    const options = session.providerMode
      ? await this.teamRoles(session.user, session.tenantId)
      : workspaceRoles(salon)
    const roles = options.filter((role) => role !== current)
    if (!salon?.suspended) roles.unshift('customer')
    return { ...session, entryRole: current, alternateRoles: roles }
  }

  @Patch('me')
  async profile(@Req() req: Request, @Body() data: Fields) {
    const session = await this.profileSession(req)
    const name = fullName(data.name)
    const birthday = data.birthDate
    if (
      birthday !== undefined &&
      birthday !== null &&
      (typeof birthday !== 'string' || !birthday || birthDateError(birthday))
    )
      throw new BadRequestException('تاریخ تولد را بررسی کنید.')
    const bio = data.bio
    const bioIssue = bio == null ? '' : typeof bio === 'string' ? bioError(bio) : 'بیوگرافی باید متن باشد.'
    if (bioIssue) throw new BadRequestException(bioIssue)
    const [saved] = await this.db.query<Pick<User, 'name' | 'birthDate' | 'bio'>>(
      `UPDATE users SET name=$1,birth_date=CASE WHEN $3 THEN $4::date ELSE birth_date END,
       bio=CASE WHEN $5 THEN $6::text ELSE bio END
       WHERE id=$2 RETURNING name,bio,to_char(birth_date,'YYYY-MM-DD') AS "birthDate"`,
      [
        name,
        session.user.id,
        birthday !== undefined,
        birthday ?? null,
        bio !== undefined,
        typeof bio === 'string' ? normalizeBio(bio) || null : null,
      ],
    )
    return { ...session, user: { ...session.user, ...saved } }
  }

  @Patch('me/avatar')
  async avatar(@Req() req: Request, @Body() data: Fields) {
    const { user } = await this.profileSession(req)
    const avatar = await thumbnail(data.avatar, 'عکس پروفایل')
    await this.db.query('UPDATE users SET avatar=$1 WHERE id=$2', [avatar, user.id])
    return { ok: true }
  }

  @Patch('me/theme')
  async theme(@Req() req: Request, @Body() data: Fields) {
    const { user } = await this.profileSession(req)
    if (data.theme !== 'light' && data.theme !== 'dark') throw new BadRequestException('ظاهر را بررسی کنید.')
    await this.db.query('UPDATE users SET theme=$1 WHERE id=$2', [data.theme, user.id])
    return { theme: data.theme }
  }
}

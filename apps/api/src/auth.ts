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
import { randomBytes } from 'node:crypto'
import type { Request, Response } from 'express'
import type { AuthStart, AuthState, User } from '../../../packages/contracts/index.js'
import { Access, cookie, hash, hostOf, issueSession, sessionCookie, sessionHash } from './access.js'
import { Database, type Query } from './database.js'
import { hashPassword, matchesPassword } from './password.js'
import { production } from './env.js'
import { thumbnail } from './thumbnail.js'
import { digits, field, fullName, phone, type Fields } from './validation.js'

const challengeCookie = 'miray_otp'
const challengeHash = (req: Request, token: string = req.cookies[challengeCookie] || '') =>
  hash(hostOf(req) + '\n' + token)

function requireVerification() {
  if (production) throw new ServiceUnavailableException('تأیید شماره با پیامک هنوز فعال نشده است.')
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
    const tenantId = await this.access.tenant(req)
    const [account] = await this.db.query('SELECT 1 FROM users WHERE phone=$1', [mobile])
    if (account || mobile === process.env.MIRAY_ADMIN_PHONE) return { step: 'password' }
    if (tenantId) throw new ForbiddenException('برای ساخت حساب به وب‌سایت میرای بروید.')
    await this.issueCode(req, res, mobile, 'signup')
    return { step: 'code' }
  }

  @Post('auth/request')
  async request(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.access.tenant(req)
    await this.issueCode(req, res, phone(data.phone), data.purpose === 'reset' ? 'reset' : 'signup')
    return { ok: true }
  }

  private async issueCode(req: Request, res: Response, mobile: string, purpose: 'signup' | 'reset') {
    requireVerification()
    const token = randomBytes(32).toString('base64url')
    await this.db.transaction(async (q) => {
      await q('DELETE FROM otp_requests WHERE expires_at<=now() OR token_hash=$1', [challengeHash(req)])
      await q(
        `INSERT INTO otp_requests(token_hash,phone,expires_at,purpose) VALUES ($1,$2,now()+interval '5 minutes',$3)`,
        [challengeHash(req, token), mobile, purpose],
      )
    })
    res.cookie(challengeCookie, token, { ...cookie, maxAge: 5 * 60_000 })
  }

  private async consumeCode(
    q: Query,
    req: Request,
    mobile: string,
    code: unknown,
    purpose: 'signup' | 'reset',
  ) {
    if (digits(field(code, 'کد تأیید', 4)) !== '1234') throw new BadRequestException('کد تأیید درست نیست.')
    const [challenge] = await q(
      'DELETE FROM otp_requests WHERE token_hash=$1 AND phone=$2 AND purpose=$3 AND expires_at>now() RETURNING phone',
      [challengeHash(req), mobile, purpose],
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
    if (await this.access.tenant(req)) throw new ForbiddenException('از وب‌سایت میرای ثبت‌نام کنید.')
    const mobile = phone(data.phone)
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

  @Post('auth/login')
  async login(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const mobile = phone(data.phone)
    const tenantId = await this.access.tenant(req)
    const [record] = await this.db.query<Omit<User, 'isAdmin'> & { password_hash: string | null }>(
      'SELECT id,phone,name,avatar,password_hash FROM users WHERE phone=$1',
      [mobile],
    )
    const invalid = () => new UnauthorizedException('شماره موبایل یا رمز عبور درست نیست.')
    if (!(await matchesPassword(data.password, record?.password_hash))) throw invalid()
    const { password_hash, ...account } = record
    const session = await this.access.describe(account, tenantId, true)
    const setCookie = await this.db.transaction(async (q) => {
      const [current] = await q('SELECT 1 FROM users WHERE id=$1 AND password_hash=$2 FOR UPDATE', [
        account.id,
        password_hash,
      ])
      if (!current) throw invalid()
      return issueSession(q, req, { userId: account.id })
    })
    setCookie(res)
    return session
  }

  @Post('auth/reset')
  async reset(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    requireVerification()
    await this.access.tenant(req)
    const mobile = phone(data.phone)
    const password = await hashPassword(data.password)
    const found = await this.db.transaction(async (q) => {
      const [account] = await q<{ id: string }>('SELECT id FROM users WHERE phone=$1 FOR UPDATE', [mobile])
      await this.consumeCode(q, req, mobile, data.code, 'reset')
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

  @Patch('me/password')
  async changePassword(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { user } = await this.access.session(req)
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
      return issueSession(q, req, { userId: user.id })
    })
    setCookie(res)
    return { ok: true }
  }

  @Post('auth/logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.db.query('DELETE FROM sessions WHERE token_hash=$1', [sessionHash(req)])
    res.clearCookie(sessionCookie, cookie)
    return { ok: true }
  }

  @Get('me')
  async me(@Req() req: Request): Promise<AuthState> {
    return (await this.access.registration(req)) ?? this.access.session(req, { includePhotos: true })
  }

  @Patch('me')
  async profile(@Req() req: Request, @Body() data: Fields) {
    const session = await this.access.session(req, { includePhotos: true })
    const name = fullName(data.name)
    await this.db.query('UPDATE users SET name=$1 WHERE id=$2', [name, session.user.id])
    return { ...session, user: { ...session.user, name } }
  }

  @Patch('me/avatar')
  async avatar(@Req() req: Request, @Body() data: Fields) {
    const { user } = await this.access.session(req)
    const avatar = await thumbnail(data.avatar, 'عکس پروفایل')
    await this.db.query('UPDATE users SET avatar=$1 WHERE id=$2', [avatar, user.id])
    return { ok: true }
  }
}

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
} from '@nestjs/common'
import { randomBytes } from 'node:crypto'
import type { CookieOptions, Request, Response } from 'express'
import type { User } from '../../../packages/contracts/index.js'
import { Access, hash, hostOf, sessionCookie, sessionHash } from './access.js'
import { Database } from './database.js'
import { production } from './env.js'
import { thumbnail } from './thumbnail.js'
import { digits, field, fullName, phone, type Fields } from './validation.js'

const cookie: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' }
const challengeCookie = 'miray_otp'
const challengeHash = (req: Request, token: string = req.cookies[challengeCookie] || '') =>
  hash(hostOf(req) + '\n' + token)

function requireTestLogin() {
  if (production) throw new ServiceUnavailableException('ورود پیامکی هنوز فعال نشده است.')
}

@Controller()
export class AuthController {
  constructor(
    @Inject(Database) private db: Database,
    @Inject(Access) private access: Access,
  ) {}

  @Post('auth/request')
  async request(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    requireTestLogin()
    await this.access.tenant(req)
    const mobile = phone(data.phone)
    const token = randomBytes(32).toString('base64url')
    await this.db.query('DELETE FROM otp_requests WHERE expires_at<=now() OR token_hash=$1', [
      challengeHash(req),
    ])
    await this.db.query(
      `INSERT INTO otp_requests(token_hash,phone,expires_at) VALUES ($1,$2,now()+interval '5 minutes')`,
      [challengeHash(req, token), mobile],
    )
    res.cookie(challengeCookie, token, { ...cookie, maxAge: 5 * 60_000 })
    return { ok: true }
  }

  @Post('auth/verify')
  async verify(@Body() data: Fields, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    requireTestLogin()
    const tenantId = await this.access.tenant(req)
    const mobile = phone(data.phone)
    if (digits(field(data.code, 'کد تأیید', 4)) !== '1234')
      throw new BadRequestException('کد تأیید درست نیست.')
    // Never create a user or open a session between verifying a new phone and
    // submitting its owner's name. The same host-bound code retains its original expiry.
    const account = await this.db.transaction(async (q) => {
      const challengeId = challengeHash(req)
      const [challenge] = await q(
        'SELECT 1 FROM otp_requests WHERE token_hash=$1 AND phone=$2 AND expires_at>now() FOR UPDATE',
        [challengeId, mobile],
      )
      if (!challenge) throw new BadRequestException('کد منقضی شده است. دوباره کد بگیرید.')
      const [existing] = await q<Omit<User, 'isAdmin'>>(
        'SELECT id,phone,name,avatar FROM users WHERE phone=$1',
        [mobile],
      )
      if (!existing && !tenantId && data.name === undefined) return { needsName: true } as const
      await q('DELETE FROM otp_requests WHERE token_hash=$1', [challengeId])
      // Tenant access is invitation-only. A login may never rename an existing account.
      if (existing || tenantId) return existing
      const [created] = await q<Omit<User, 'isAdmin'>>(
        `INSERT INTO users(phone,name) VALUES ($1,$2)
        ON CONFLICT(phone) DO UPDATE SET phone=excluded.phone RETURNING id,phone,name,avatar`,
        [mobile, fullName(data.name)],
      )
      return created
    })
    if (!account) throw new ForbiddenException('این شماره به مدیریت این سالن دسترسی ندارد.')
    if ('needsName' in account) return account
    const session = await this.access.describe(account, tenantId, true)
    const token = randomBytes(32).toString('base64url')
    await this.db.query('DELETE FROM sessions WHERE expires_at<=now() OR token_hash=$1', [sessionHash(req)])
    await this.db.query(
      `INSERT INTO sessions(token_hash,user_id,host,expires_at) VALUES ($1,$2,$3,now()+interval '30 days')`,
      [hash(token), account.id, hostOf(req)],
    )
    res.clearCookie(challengeCookie, cookie)
    res.cookie(sessionCookie, token, { ...cookie, maxAge: 30 * 86400_000 })
    return session
  }

  @Post('auth/logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.db.query('DELETE FROM sessions WHERE token_hash=$1', [sessionHash(req)])
    res.clearCookie(sessionCookie, cookie)
    return { ok: true }
  }

  @Get('me')
  me(@Req() req: Request) {
    return this.access.session(req, { includePhotos: true })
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

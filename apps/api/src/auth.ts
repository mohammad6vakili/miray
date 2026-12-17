import {
  BadRequestException,
  Body,
  Controller,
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
import sharp from 'sharp'
import { avatarMaxLength, avatarSize, type User } from '../../../packages/contracts/index.js'
import { Access, hash, hostOf, sessionCookie, sessionHash } from './access.js'
import { Database } from './database.js'
import { production } from './env.js'
import { digits, field, phone, type Fields } from './validation.js'

const cookie: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' }
const challengeCookie = 'miray_otp'

function requireTestLogin() {
  if (production) throw new ServiceUnavailableException('ورود پیامکی هنوز فعال نشده است.')
}

async function profilePhoto(value: unknown) {
  if (value === null) return null
  const invalid = new BadRequestException('عکس پروفایل معتبر نیست. عکس دیگری انتخاب کنید.')
  const prefix = 'data:image/jpeg;base64,'
  if (typeof value !== 'string' || value.length > avatarMaxLength || !value.startsWith(prefix)) throw invalid
  const encoded = value.slice(prefix.length)
  const bytes = Buffer.from(encoded, 'base64')
  if (bytes.toString('base64') !== encoded || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw invalid

  // Only retain the decoded pixels. Discard metadata and anything appended to the JPEG.
  try {
    const image = sharp(bytes, { limitInputPixels: avatarSize ** 2 })
    const { format, width, height } = await image.metadata()
    if (format !== 'jpeg' || width !== avatarSize || height !== avatarSize) throw invalid
    const webp = await image.webp({ quality: 80 }).toBuffer()
    const avatar = 'data:image/webp;base64,' + webp.toString('base64')
    if (avatar.length > avatarMaxLength) throw invalid
    return avatar
  } catch {
    throw invalid
  }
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
      hash(req.cookies[challengeCookie] || ''),
    ])
    await this.db.query(
      `INSERT INTO otp_requests(token_hash,phone,expires_at) VALUES ($1,$2,now()+interval '5 minutes')`,
      [hash(token), mobile],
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
    const [challenge] = await this.db.query(
      'DELETE FROM otp_requests WHERE token_hash=$1 AND phone=$2 AND expires_at>now() RETURNING phone',
      [hash(req.cookies[challengeCookie] || ''), mobile],
    )
    if (!challenge) throw new BadRequestException('کد منقضی شده است. دوباره کد بگیرید.')

    const [account] = await this.db.query<Omit<User, 'isAdmin'>>(
      'INSERT INTO users(phone) VALUES ($1) ON CONFLICT(phone) DO UPDATE SET phone=excluded.phone RETURNING id,phone,name,avatar',
      [mobile],
    )
    const session = await this.access.describe(account, tenantId)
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
    return this.access.session(req, { includeAvatar: true })
  }

  @Patch('me')
  async profile(@Req() req: Request, @Body() data: Fields) {
    const session = await this.access.session(req, { includeAvatar: true })
    const name = field(data.name, 'نام و نام خانوادگی', 100, 2)
    await this.db.query('UPDATE users SET name=$1 WHERE id=$2', [name, session.user.id])
    return { ...session, user: { ...session.user, name } }
  }

  @Patch('me/avatar')
  async avatar(@Req() req: Request, @Body() data: Fields) {
    const { user } = await this.access.session(req)
    const avatar = await profilePhoto(data.avatar)
    await this.db.query('UPDATE users SET avatar=$1 WHERE id=$2', [avatar, user.id])
    return { ok: true }
  }
}

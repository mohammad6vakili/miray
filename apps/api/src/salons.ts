import { hashPassword } from './password.js'
import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common'
import { randomBytes, randomUUID } from 'node:crypto'
import type { Request, Response } from 'express'
import {
  salonSetupCookie,
  type BranchAddress,
  type Payment,
  type Salon,
  type SalonCreated,
} from '../../../packages/contracts/index.js'
import {
  Access,
  domainEligible,
  hash,
  hostOf,
  cookie,
  paymentOrigin,
  salonColumns,
  salonOrigin,
  sessionHash,
} from './access.js'
import { Database } from './database.js'
import { insertSalon, salonAvailability, salonDraft } from './salon-creation.js'
import { SmsService } from './sms.js'
import { paymentsQuery, Subscriptions } from './subscriptions.js'
import { branchAddress, domain, field, phone, unique, type Fields } from './validation.js'

@Controller('salons')
export class SalonsController {
  constructor(
    @Inject(Database) private db: Database,
    @Inject(Access) private access: Access,
    @Inject(Subscriptions) private subscriptions: Subscriptions,
    @Inject(SmsService) private sms: SmsService,
  ) {}

  @Get('mine')
  async ownedAddresses(@Req() req: Request) {
    const user = await this.access.setup(req)
    if ('needsSalon' in user) return []
    const salons = await this.db.scoped({ ownerId: user.id })<Pick<Salon, 'id' | 'name' | 'slug'>>(
      'SELECT id,name,slug FROM salons WHERE owner_id=$1 ORDER BY created_at DESC, id',
      [user.id],
    )
    return salons.map(({ id, name, slug }) => ({ id, name, url: salonOrigin(req, slug) }))
  }

  @Get('availability/:slug')
  async availability(@Req() req: Request, @Param('slug') candidate: string) {
    await this.access.setup(req)
    return salonAvailability(this.db, candidate)
  }

  @Post()
  async create(
    @Req() req: Request,
    @Body() data: Fields,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SalonCreated> {
    const user = await this.access.setup(req)
    const draft = salonDraft(data, 'owner')
    const { ownerName } = draft
    const registering = 'needsSalon' in user
    const passwordHash = registering ? await hashPassword(data.password) : null
    const ownerId = registering ? randomUUID() : user.id
    const origin = salonOrigin(req, draft.slug)
    const token = randomBytes(32).toString('base64url')
    const ticket = sessionHash(req, salonSetupCookie)
    const salon = await this.db.transaction(
      async (q) => {
        if (!registering) {
          const [account] = await q('SELECT id FROM users WHERE id=$1 FOR UPDATE', [ownerId])
          if (!account) throw new UnauthorizedException('دوباره شمارهٔ موبایل را تأیید کنید.')
        }
        const [grant] = await q(
          `SELECT token_hash FROM sessions WHERE token_hash=$1 AND host=$2 AND purpose='setup'
           AND user_id IS NOT DISTINCT FROM $3::uuid AND pending_phone IS NOT DISTINCT FROM $4::text
           AND expires_at>now() FOR UPDATE`,
          [ticket, hostOf(req), registering ? null : ownerId, registering ? user.phone : null],
        )
        if (!grant) throw new UnauthorizedException('دوباره شمارهٔ موبایل را تأیید کنید.')
        if (registering) {
          const [created] = await q(
            'INSERT INTO users(id,phone,name,password_hash) VALUES ($1,$2,$3,$4) ON CONFLICT(phone) DO NOTHING RETURNING id',
            [ownerId, user.phone, ownerName, passwordHash],
          )
          // A concurrent signup or an invitation can claim the phone first.
          if (!created) {
            await q('DELETE FROM sessions WHERE token_hash=$1', [ticket])
            return null
          }
        }
        const created = await insertSalon(q, ownerId, draft)
        // The temporary credential can now back only this one-time handoff.
        await q(
          `UPDATE sessions SET purpose='launch',user_id=$2,pending_phone=NULL,expires_at=now()+interval '5 minutes'
           WHERE token_hash=$1`,
          [ticket, ownerId],
        )
        await q(
          'INSERT INTO salon_launches(token_hash,salon_id,user_id,host,onboarding_session) VALUES ($1,$2,$3,$4,$5)',
          [hash(token), created.id, ownerId, new URL(origin).hostname, ticket],
        )
        return created
      },
      { ownerId },
    )
    res.clearCookie(salonSetupCookie, cookie)
    if (!salon) throw new UnauthorizedException('حساب این شماره ایجاد شده است. دوباره وارد شوید.')
    return { ...salon, launch: { origin, token } }
  }

  @Patch(':id')
  async update(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user } = await this.access.own(req, salonId)
    return this.db.transaction(
      async (q) => {
        // Merge and validate against the current primary address under the same lock as branch promotion.
        const [current] = await q<BranchAddress>(
          'SELECT province,city,address FROM salons WHERE id=$1 AND owner_id=$2 AND NOT suspended FOR UPDATE',
          [salonId, user.id],
        )
        if (!current) throw new ForbiddenException('برای فعال‌سازی سالن با تیم میرای تماس بگیرید.')
        const { province, city, address } = branchAddress(data, current)
        const [updated] = await q<Salon>(
          `UPDATE salons SET name=coalesce($1,name), province=$2, city=$3, address=$4, phone=coalesce($5,phone)
           WHERE id=$6 AND owner_id=$7 RETURNING ${salonColumns}`,
          [
            data.name == null ? null : field(data.name, 'نام سالن', 100, 2),
            province,
            city,
            address,
            data.phone == null ? null : phone(data.phone, false),
            salonId,
            user.id,
          ],
        )
        await q(
          'UPDATE branches SET province=$2,city=$3,address=$4,phone=$5 WHERE salon_id=$1 AND is_primary',
          [salonId, province, city, address, updated.phone],
        )
        return updated
      },
      { ownerId: user.id, salonId },
    )
  }

  @Get([':id/sms', ':id/sms/balance'])
  async smsAccount(@Req() req: Request, @Param('id') salonId: string) {
    const { user } = await this.access.own(req, salonId)
    return this.sms.account({ salonId, ownerId: user.id }, !req.path.endsWith('/balance'))
  }

  @Post(':id/sms/top-up')
  async topUpSms(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user } = await this.access.own(req, salonId)
    return this.sms.topUp({ salonId, ownerId: user.id }, data)
  }

  @Get(':id/payments')
  async history(@Req() req: Request, @Param('id') salonId: string) {
    const { user } = await this.access.own(req, salonId)
    return this.db.scoped({ ownerId: user.id, salonId })<Payment>(
      paymentsQuery + ' WHERE salon_id=$1 ORDER BY created_at DESC',
      [salonId],
    )
  }

  @Get(':id/payments/export')
  async exportHistory(@Req() req: Request, @Param('id') salonId: string) {
    const { user } = await this.access.own(req, salonId)
    return this.subscriptions.exportHistory(salonId, user.id)
  }

  @Post(':id/subscription/quote')
  async quote(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user } = await this.access.own(req, salonId)
    return this.subscriptions.quote(salonId, user.id, data)
  }

  @Post(':id/subscription/cancel')
  async cancel(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user } = await this.access.own(req, salonId)
    return this.subscriptions.cancel(salonId, user.id, data)
  }

  @Post(':id/subscribe')
  async subscribe(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user } = await this.access.own(req, salonId)
    // Access.own has already verified the salon's hostname.
    return this.subscriptions.checkout(salonId, user.id, data, paymentOrigin(req))
  }

  @Post(':id/subscription/verify')
  async verify(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user } = await this.access.own(req, salonId)
    return this.subscriptions.verify(salonId, user.id, data)
  }

  @Post(':id/domain')
  async requestDomain(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user } = await this.access.own(req, salonId)
    const [updated] = await unique(
      this.db.scoped({ ownerId: user.id, salonId })<Salon>(
        `UPDATE salons SET domain=$1, domain_status='pending', domain_note=''
       WHERE id=$2 AND owner_id=$3 AND ${domainEligible} AND (domain IS NULL OR domain_status='rejected')
       RETURNING ${salonColumns}`,
        [domain(data.domain), salonId, user.id],
      ),
      'این دامنه قبلاً برای سالنی دیگر ثبت شده است.',
    )
    if (!updated)
      throw new ForbiddenException(
        'اشتراک حرفه‌ای یا بی‌نهایت و نداشتن دامنه فعال یا در انتظار تأیید لازم است.',
      )
    return updated
  }

  @Delete(':id/domain')
  async removeDomain(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user, salon } = await this.access.own(req, salonId)
    if (salon.suspended) throw new ForbiddenException('برای فعال‌سازی سالن با تیم میرای تماس بگیرید.')
    // A pending request may have been approved or replaced while the owner was reviewing it.
    const expected =
      'domain' in data || 'domainStatus' in data
        ? { domain: domain(data.domain), domainStatus: field(data.domainStatus, 'وضعیت دامنه', 16) }
        : salon
    const [updated] = await this.db.scoped({ ownerId: user.id, salonId })<Salon>(
      `UPDATE salons SET domain=NULL,domain_status=NULL,domain_note=''
       WHERE id=$1 AND owner_id=$2 AND NOT suspended
       AND domain IS NOT DISTINCT FROM $3 AND domain_status IS NOT DISTINCT FROM $4 RETURNING ${salonColumns}`,
      [salonId, user.id, expected.domain, expected.domainStatus],
    )
    if (!updated) throw new ConflictException('دامنه یا وضعیت آن تغییر کرده است. دوباره بررسی کنید.')
    return updated
  }
}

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
import { randomUUID } from 'node:crypto'
import type { Request, Response } from 'express'
import type { BranchAddress, Payment, Salon, SlugAvailability } from '../../../packages/contracts/index.js'
import {
  Access,
  domainEligible,
  hostOf,
  issueSession,
  paymentOrigin,
  salonColumns,
  sessionHash,
} from './access.js'
import { Database } from './database.js'
import { SmsService } from './sms.js'
import { paymentsQuery, Subscriptions } from './subscriptions.js'
import {
  branchAddress,
  domain,
  field,
  fullName,
  parseSalonSlug,
  phone,
  unique,
  type Fields,
} from './validation.js'

function alreadyOwned() {
  return new ConflictException({
    code: 'SALON_ALREADY_OWNED',
    message: 'با این شماره قبلاً یک سالن ثبت شده است. برای افزودن شعبه به «سالن و شعبه‌ها» بروید.',
  })
}

@Controller('salons')
export class SalonsController {
  constructor(
    @Inject(Database) private db: Database,
    @Inject(Access) private access: Access,
    @Inject(Subscriptions) private subscriptions: Subscriptions,
    @Inject(SmsService) private sms: SmsService,
  ) {}

  private async ensureNoSalon(ownerId: string) {
    const [owned] = await this.db.scoped({ ownerId })('SELECT 1 FROM salons WHERE owner_id=$1', [ownerId])
    if (owned) throw alreadyOwned()
  }

  private async creationUser(req: Request) {
    const registration = await this.access.registration(req)
    if (registration) return registration
    const { user, tenantId } = await this.access.salonAccount(req)
    if (tenantId) throw new ForbiddenException('از وب‌سایت میرای سالن جدید بسازید.')
    await this.ensureNoSalon(user.id)
    return user
  }

  @Get('availability/:slug')
  async availability(@Req() req: Request, @Param('slug') candidate: string): Promise<SlugAvailability> {
    await this.creationUser(req)
    const { slug, reserved } = parseSalonSlug(candidate)
    if (reserved) return { status: 'reserved' }
    const [match] = await this.db.scoped({ slug })('SELECT 1 FROM salons WHERE slug=$1', [slug])
    return { status: match ? 'taken' : 'available' }
  }

  @Post()
  async create(@Req() req: Request, @Body() data: Fields, @Res({ passthrough: true }) res: Response) {
    const user = await this.creationUser(req)
    const { slug, reserved } = parseSalonSlug(data.slug)
    if (reserved) throw new ConflictException('این آدرس رزرو شده است. آدرس دیگری انتخاب کنید.')
    const ownerName = fullName(data.ownerName)
    const { province, city, address } = branchAddress(data)
    const registering = 'needsSalon' in user
    const ownerId = registering ? randomUUID() : user.id
    const result = await this.db.transaction(
      async (q) => {
        if (registering) {
          // Claim the verified phone once. A failed salon insert rolls back both the
          // account insert and this deletion, so the owner can correct the form.
          const [grant] = await q(
            `DELETE FROM sessions WHERE token_hash=$1 AND host=$2 AND pending_phone=$3
             AND expires_at>now() RETURNING pending_phone`,
            [sessionHash(req), hostOf(req), user.phone],
          )
          if (!grant) throw new UnauthorizedException('دوباره وارد حساب خود شوید.')
          const [created] = await q(
            'INSERT INTO users(id,phone,name) VALUES ($1,$2,$3) ON CONFLICT(phone) DO NOTHING RETURNING id',
            [ownerId, user.phone, ownerName],
          )
          // A concurrent signup or a staff invitation created this account. Never
          // attach the stale registration to it or change its owner's name.
          if (!created) return null
        }
        const [salon] = await unique(
          q<Salon>(
            `INSERT INTO salons(owner_id,name,slug,province,city,address,phone) VALUES ($1,$2,$3,$4,$5,$6,$7)
            ON CONFLICT (owner_id) DO NOTHING RETURNING ${salonColumns}`,
            [
              ownerId,
              field(data.name, 'نام سالن', 100, 2),
              slug,
              province,
              city,
              address,
              phone(data.phone, false),
            ],
          ),
          'این آدرس قبلاً انتخاب شده است. آدرس دیگری وارد کنید.',
        )
        // Only the winning insert can update the authenticated owner's account.
        if (!salon) throw alreadyOwned()
        if (!registering)
          await q('UPDATE users SET name=$1 WHERE id=$2 AND name IS DISTINCT FROM $1', [ownerName, ownerId])
        return { salon, setCookie: registering ? await issueSession(q, req, { userId: ownerId }) : null }
      },
      { ownerId },
    )
    if (!result) {
      const [existing] = await this.db.query<{ id: string }>('SELECT id FROM users WHERE phone=$1', [
        user.phone,
      ])
      if (existing) await this.ensureNoSalon(existing.id)
      throw new UnauthorizedException('حساب این شماره ایجاد شده است. دوباره وارد شوید.')
    }
    result.setCookie?.(res)
    return result.salon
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
    // Access.own has already verified this session's platform or tenant hostname.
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

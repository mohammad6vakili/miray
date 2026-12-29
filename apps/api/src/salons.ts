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
} from '@nestjs/common'
import type { Request } from 'express'
import type { Payment, Salon, SlugAvailability } from '../../../packages/contracts/index.js'
import { Access, domainEligible, paymentOrigin, salonColumns } from './access.js'
import { Database } from './database.js'
import { SmsService } from './sms.js'
import { paymentsQuery, Subscriptions } from './subscriptions.js'
import { domain, field, fullName, parseSalonSlug, phone, unique, type Fields } from './validation.js'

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

  private async creationUser(req: Request) {
    const { user, tenantId } = await this.access.salonAccount(req)
    if (tenantId) throw new ForbiddenException('از وب‌سایت میرای سالن جدید بسازید.')
    const [owned] = await this.db.scoped({ ownerId: user.id })('SELECT 1 FROM salons WHERE owner_id=$1', [
      user.id,
    ])
    if (owned) throw alreadyOwned()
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
  async create(@Req() req: Request, @Body() data: Fields) {
    const user = await this.creationUser(req)
    const { slug, reserved } = parseSalonSlug(data.slug)
    if (reserved) throw new ConflictException('این آدرس رزرو شده است. آدرس دیگری انتخاب کنید.')
    const ownerName = fullName(data.ownerName)
    return this.db.transaction(
      async (q) => {
        const [salon] = await unique(
          q<Salon>(
            `INSERT INTO salons(owner_id,name,slug,city,address,phone) VALUES ($1,$2,$3,$4,$5,$6)
            ON CONFLICT (owner_id) DO NOTHING RETURNING ${salonColumns}`,
            [
              user.id,
              field(data.name, 'نام سالن', 100, 2),
              slug,
              field(data.city, 'شهر', 80, 0),
              field(data.address, 'نشانی', 500, 0),
              phone(data.phone, false),
            ],
          ),
          'این آدرس قبلاً انتخاب شده است. آدرس دیگری وارد کنید.',
        )
        // Only the winning insert can update the authenticated owner's account.
        if (!salon) throw alreadyOwned()
        await q('UPDATE users SET name=$1 WHERE id=$2 AND name IS DISTINCT FROM $1', [ownerName, user.id])
        return salon
      },
      { ownerId: user.id },
    )
  }

  @Patch(':id')
  async update(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user } = await this.access.own(req, salonId)
    return this.db.transaction(
      async (q) => {
        // Apply only supplied fields, after waiting for any in-flight primary branch change.
        const [updated] = await q<Salon>(
          `UPDATE salons SET name=coalesce($1,name), city=coalesce($2,city),
           address=coalesce($3,address), phone=coalesce($4,phone)
           WHERE id=$5 AND owner_id=$6 AND NOT suspended RETURNING ${salonColumns}`,
          [
            data.name == null ? null : field(data.name, 'نام سالن', 100, 2),
            data.city == null ? null : field(data.city, 'شهر', 80, 0),
            data.address == null ? null : field(data.address, 'نشانی', 500, 0),
            data.phone == null ? null : phone(data.phone, false),
            salonId,
            user.id,
          ],
        )
        if (!updated) throw new ForbiddenException('برای فعال‌سازی سالن با تیم میرای تماس بگیرید.')
        await q('UPDATE branches SET city=$2,address=$3,phone=$4 WHERE salon_id=$1 AND is_primary', [
          salonId,
          updated.city,
          updated.address,
          updated.phone,
        ])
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

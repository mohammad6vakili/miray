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
import type { Payment, Salon, SlugAvailability, Ticket } from '../../../packages/contracts/index.js'
import { Access, salonColumns } from './access.js'
import { Database } from './database.js'
import { paymentsQuery, Subscriptions } from './subscriptions.js'
import { domain, field, parseSalonSlug, phone, unique, type Fields } from './validation.js'

export const ticketsQuery = `SELECT id,salon_id AS "salonId",name,phone,message,reply,created_at AS "createdAt" FROM tickets`
export const domainEligible = `NOT suspended AND plan IN ('pro', 'infinite') AND expires_at>now()`

@Controller('salons')
export class SalonsController {
  constructor(
    @Inject(Database) private db: Database,
    @Inject(Access) private access: Access,
    @Inject(Subscriptions) private subscriptions: Subscriptions,
  ) {}

  private async creationUser(req: Request) {
    const { user, tenantId } = await this.access.session(req)
    if (tenantId) throw new ForbiddenException('از وب‌سایت میرای سالن جدید بسازید.')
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
    const [salon] = await unique(
      this.db.scoped({ ownerId: user.id })<Salon>(
        `INSERT INTO salons(owner_id,name,slug,city,address,phone) VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${salonColumns}`,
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
    return salon
  }

  @Patch(':id')
  async update(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { salon, user } = await this.access.own(req, salonId)
    const [updated] = await this.db.scoped({ ownerId: user.id, salonId })<Salon>(
      `UPDATE salons SET name=$1, city=$2, address=$3, phone=$4 WHERE id=$5 AND owner_id=$6 AND NOT suspended RETURNING ${salonColumns}`,
      [
        field(data.name ?? salon.name, 'نام سالن', 100, 2),
        field(data.city ?? salon.city, 'شهر', 80, 0),
        field(data.address ?? salon.address, 'نشانی', 500, 0),
        phone(data.phone ?? salon.phone, false),
        salonId,
        user.id,
      ],
    )
    if (!updated) throw new ForbiddenException('برای فعال‌سازی سالن با پشتیبانی تماس بگیرید.')
    return updated
  }

  @Get(':id/payments')
  async history(@Req() req: Request, @Param('id') salonId: string) {
    const { user } = await this.access.own(req, salonId)
    return this.db.scoped({ ownerId: user.id, salonId })<Payment>(
      paymentsQuery + ' WHERE salon_id=$1 ORDER BY created_at DESC',
      [salonId],
    )
  }

  @Post(':id/subscribe')
  async subscribe(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user } = await this.access.own(req, salonId)
    return this.subscriptions.subscribe(salonId, user.id, data, 'test')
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
    if (salon.suspended) throw new ForbiddenException('برای فعال‌سازی سالن با پشتیبانی تماس بگیرید.')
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

  @Get(':id/tickets')
  async tickets(@Req() req: Request, @Param('id') salonId: string) {
    const { user } = await this.access.own(req, salonId)
    return this.db.scoped({ ownerId: user.id, salonId })<Ticket>(
      ticketsQuery + ' WHERE salon_id=$1 ORDER BY created_at DESC',
      [salonId],
    )
  }

  @Post(':id/tickets')
  async ticket(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { salon, user } = await this.access.own(req, salonId)
    const [created] = await this.db.scoped({ ownerId: user.id, salonId })<Ticket>(
      'INSERT INTO tickets(salon_id,name,phone,message) VALUES ($1,$2,$3,$4) RETURNING id,salon_id AS "salonId",name,phone,message,reply,created_at AS "createdAt"',
      [salon.id, user.name || salon.name, user.phone, field(data.message, 'متن پیام', 3000)],
    )
    return created
  }
}

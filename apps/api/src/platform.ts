import { hashPassword } from './password.js'
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common'
import type { Request } from 'express'
import { randomUUID } from 'node:crypto'
import {
  normalizeFullName,
  type AdminData,
  type Salon,
  type User,
  type SmsPayment,
} from '../../../packages/contracts/index.js'
import { Access, asUser, domainEligible, salonColumns } from './access.js'
import { Database } from './database.js'
import { insertSalon, salonAvailability, salonDraft } from './salon-creation.js'
import { smsPaymentsQuery } from './sms.js'
import { paymentsQuery, Subscriptions } from './subscriptions.js'
import { domain, field, flag, id, phone, type Fields } from './validation.js'

function found<T>(rows: T[]) {
  if (!rows.length) throw new NotFoundException('موردی پیدا نشد.')
  return rows[0]
}

@Controller()
export class PublicController {
  constructor(@Inject(Database) private db: Database) {}

  @Post('contact')
  async contact(@Body() data: Fields) {
    const id = randomUUID()
    await this.db.scoped({ contact: true })(
      'INSERT INTO tickets(id,name,phone,message) VALUES ($1,$2,$3,$4)',
      [id, field(data.name, 'نام', 100, 2), phone(data.phone), field(data.message, 'متن پیام', 3000)],
    )
    return { id }
  }

  @Post('demos')
  async demo(@Body() data: Fields) {
    return found(
      await this.db.query(
        'INSERT INTO demos(name,phone,salon_name,preferred_time) VALUES ($1,$2,$3,$4) RETURNING id',
        [
          field(data.name, 'نام', 100, 2),
          phone(data.phone),
          field(data.salonName, 'نام سالن', 100, 0),
          field(data.time, 'زمان تماس', 100, 0),
        ],
      ),
    )
  }
}

@Controller('admin')
export class AdminController {
  constructor(
    @Inject(Database) private db: Database,
    @Inject(Access) private access: Access,
    @Inject(Subscriptions) private subscriptions: Subscriptions,
  ) {}

  @Get()
  async overview(@Req() req: Request): Promise<AdminData> {
    await this.access.admin(req)
    return this.db.transaction(
      async (query) => {
        const salons = await query<Salon & { ownerId: string }>(
          `SELECT ${salonColumns},owner_id AS "ownerId" FROM salons ORDER BY created_at DESC`,
        )
        const users = (
          await query<Omit<User, 'isAdmin'>>('SELECT id,name,phone FROM users ORDER BY created_at DESC')
        ).map((user) => asUser(user))
        const owners = new Map(users.map((user) => [user.id, user]))
        return {
          users,
          walletPending: (
            await query<{ count: number }>(
              "SELECT count(*)::int AS count FROM wallet_withdrawals WHERE status IN ('requested','approved')",
            )
          )[0].count,
          salons: salons.map(({ ownerId, ...salon }) => ({ ...salon, owner: owners.get(ownerId)! })),
          payments: await query(paymentsQuery + ' ORDER BY created_at DESC'),
          // Verified receipts that did not grant access must stay separate from posted sales.
          paymentReviews: await query(
            `SELECT id, salon_id AS "salonId", updated_at AS "createdAt", ref_id AS "refId",
                    details->>'plan' AS plan, details->>'action' AS action,
                    (details->>'due')::float8 AS amount
             FROM subscription_checkouts WHERE state='review' ORDER BY updated_at DESC`,
          ),
          smsPayments: await query<SmsPayment>(smsPaymentsQuery + ' ORDER BY created_at DESC'),
          tickets: await query(
            `SELECT id,salon_id AS "salonId",name,phone,message,reply,created_at AS "createdAt"
             FROM tickets WHERE salon_id IS NULL ORDER BY created_at DESC`,
          ),
          demos: await query(
            'SELECT id,name,phone,salon_name AS "salonName",preferred_time AS time,done,created_at AS "createdAt" FROM demos ORDER BY created_at DESC',
          ),
        }
      },
      { admin: true },
    )
  }

  @Get('salons/availability/:slug')
  async availability(@Req() req: Request, @Param('slug') candidate: string) {
    await this.access.admin(req)
    return salonAvailability(this.db, candidate)
  }

  @Post('salons')
  async createSalon(@Req() req: Request, @Body() data: Fields): Promise<AdminData['salons'][number]> {
    const admin = await this.access.admin(req)
    const ownerPhone = phone(data.ownerPhone)
    if (ownerPhone === admin.phone)
      throw new BadRequestException({
        code: 'ADMIN_OWNER',
        message: 'شمارهٔ مدیر میرای نمی‌تواند شمارهٔ صاحب سالن باشد.',
      })
    const draft = salonDraft(data, 'admin')
    const passwordHash = data.password === undefined ? null : await hashPassword(data.password)
    return this.db.transaction(
      async (q) => {
        // Admin creation verifies the number only for this operation. It never issues a login session.
        type Owner = Pick<User, 'id' | 'phone' | 'name'>
        const [created] = passwordHash
          ? await q<Owner>(
              'INSERT INTO users(phone,name,password_hash) VALUES ($1,$2,$3) ON CONFLICT(phone) DO NOTHING RETURNING id,phone,name',
              [ownerPhone, draft.ownerName, passwordHash],
            )
          : []
        const [existing] = created
          ? []
          : await q<{ id: string }>('SELECT id FROM users WHERE phone=$1', [ownerPhone])
        const ownerId = created?.id ?? existing?.id
        if (!ownerId) throw new BadRequestException('رمز عبور مالک جدید را وارد کنید.')
        // Take the unique ownership claim before locking an existing profile, in the same
        // order as self-registration. A name mismatch rolls back the whole operation.
        let salon = await insertSalon(q, ownerId, draft)
        const owner =
          created ??
          found(
            await q<Owner>('SELECT id,phone,name FROM users WHERE id=$1 AND phone=$2 FOR SHARE', [
              ownerId,
              ownerPhone,
            ]),
          )
        if (normalizeFullName(owner.name) !== draft.ownerName) {
          throw new ConflictException({
            code: 'OWNER_NAME_MISMATCH',
            message: 'نام صاحب سالن با نام ثبت‌شده برای این شماره مطابقت ندارد.',
          })
        }

        if ('plan' in data || 'months' in data) {
          salon = await this.subscriptions.grantByAdmin(q, salon.id, admin.id, {
            plan: data.plan,
            months: data.months,
            billingRevision: salon.billingRevision,
            requestId: randomUUID(),
          })
        }
        return { ...salon, owner: asUser(owner) }
      },
      { admin: true },
    )
  }

  @Patch('salons/:id')
  async editSalon(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const admin = await this.access.admin(req)
    if (['plan', 'suspended', 'domainStatus'].filter((key) => key in data).length !== 1) {
      throw new BadRequestException('یک تغییر را انتخاب کنید.')
    }
    if ('plan' in data) return this.subscriptions.subscribe(salonId, admin.id, data, 'admin')
    if ('suspended' in data) {
      return found(
        await this.db.scoped({ admin: true })<Salon>(
          'UPDATE salons SET suspended=$1,billing_version=billing_version+CASE WHEN suspended IS DISTINCT FROM $1 THEN 1 ELSE 0 END WHERE id=$2 RETURNING ' +
            salonColumns,
          [flag(data.suspended), id(salonId)],
        ),
      )
    }
    const status = data.domainStatus
    if (status !== 'active' && status !== 'rejected' && status !== 'pending')
      throw new BadRequestException('وضعیت دامنه را انتخاب کنید.')
    const note = field(data.domainNote, 'توضیح دامنه', 500, status === 'active' ? 0 : 1)
    const [updated] = await this.db.scoped({ admin: true })<Salon>(
      `UPDATE salons SET domain_status=$1,domain_note=$2 WHERE id=$3 AND domain=$4 AND domain_status='pending'
       AND ${domainEligible} RETURNING ${salonColumns}`,
      [status, note, id(salonId), domain(data.domain)],
    )
    if (!updated) throw new ConflictException('دامنه یا وضعیت اشتراک تغییر کرده است. صفحه را تازه کنید.')
    return updated
  }

  @Patch('demos/:id')
  async toggleDemo(@Req() req: Request, @Param('id') demoId: string, @Body() data: Fields) {
    await this.access.admin(req)
    return found(
      await this.db.query('UPDATE demos SET done=$1 WHERE id=$2 RETURNING id, done', [
        flag(data.done),
        id(demoId),
      ]),
    )
  }

  @Patch('tickets/:id')
  async saveContactNote(@Req() req: Request, @Param('id') ticketId: string, @Body() data: Fields) {
    await this.access.admin(req)
    const reply = field(data.reply, 'یادداشت پیگیری', 3000)
    const ticket = id(ticketId)
    const q = this.db.scoped({ admin: true })
    const [saved] = await q(
      'UPDATE tickets SET reply=$1 WHERE id=$2 AND salon_id IS NULL AND (reply IS NULL OR reply=$1) RETURNING id, reply',
      [reply, ticket],
    )
    if (saved) return saved
    found(await q('SELECT id FROM tickets WHERE id=$1 AND salon_id IS NULL', [ticket]))
    throw new ConflictException('برای این پیام قبلاً یادداشت ثبت شده است.')
  }
}

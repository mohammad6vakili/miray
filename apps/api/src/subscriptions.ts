import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import {
  activePlan,
  hasFeature,
  plans,
  type Payment,
  type Salon,
  type SubscriptionQuote,
} from '../../../packages/contracts/index.js'
import { salonColumns } from './access.js'
import {
  calculateQuote,
  checkState,
  periodEnd,
  rate,
  selection,
  type BillingState,
  type Selection,
} from './billing.js'
import { Database, type Query } from './database.js'
import { production } from './env.js'
import { field, id, type Fields } from './validation.js'

export const paymentsQuery = `SELECT id, salon_id AS "salonId", plan, amount::float8 AS amount, months,
  created_at AS "createdAt", source, action, previous_plan AS "previousPlan", starts_at AS "startsAt",
  expires_at AS "expiresAt", credit_used::float8 AS "creditUsed", cancelled_at AS "cancelledAt" FROM payments`

const stale = () =>
  new ConflictException('زمان بررسی یا وضعیت اشتراک تغییر کرده است. مبلغ را دوباره بررسی کنید.')

export async function lockedSalon(q: Query, salonId: string, actorId: string, admin = false) {
  const [row] = await q('SELECT id FROM salons WHERE id=$1 AND ($2::boolean OR owner_id=$3) FOR UPDATE', [
    id(salonId),
    admin,
    actorId,
  ])
  if (!row) throw new NotFoundException('سالن پیدا نشد.')
  // Read the actual time and the effective plan after waiting for concurrent checkouts.
  const [salon] = await q<BillingState>(
    `SELECT ${salonColumns}, date_trunc('milliseconds',statement_timestamp()) AS at
     FROM salons WHERE id=$1`,
    [salonId],
  )
  return salon
}
async function current(q: Query, salonId: string) {
  return (await q<Salon>(`SELECT ${salonColumns} FROM salons WHERE id=$1`, [salonId]))[0]
}

async function grant(q: Query, salon: BillingState, choice: Selection) {
  if (!choice.months) throw new BadRequestException('مدت اشتراک هدیه را انتخاب کنید.')
  const now = salon.at.getTime()
  const previousPlan = activePlan(salon, now)
  const startsAt =
    previousPlan === choice.plan ? new Date(salon.expiresAt!).toISOString() : salon.at.toISOString()
  const carry =
    previousPlan && previousPlan !== choice.plan
      ? Math.round(((new Date(salon.expiresAt!).getTime() - now) * rate(previousPlan)) / rate(choice.plan))
      : 0
  const expiresAt = await periodEnd(q, startsAt, choice.months, carry)
  return { ...choice, previousPlan, startsAt, expiresAt, action: 'grant' as const, amount: 0, creditUsed: 0 }
}

async function reviewed(q: Query, salon: BillingState, actor: string, choice: Selection, quoteId: unknown) {
  const [row] = await q<{ details: SubscriptionQuote }>(
    `SELECT details FROM subscription_quotes WHERE id=$1 AND actor_id=$2 AND salon_id=$3
      AND revision=$4 AND valid_until>statement_timestamp()`,
    [id(field(quoteId, 'شناسهٔ پیش‌فاکتور', 36, 36)), actor, salon.id, salon.billingRevision],
  )
  if (
    !row ||
    row.details.plan !== choice.plan ||
    row.details.months !== choice.months ||
    row.details.monthlyRate !== rate(choice.plan) ||
    !row.details.available
  )
    throw stale()
  const invoice = row.details
  // Time spent in the checkout dialog must never shorten a purchased period.
  if (invoice.action === 'purchase' || invoice.action === 'upgrade') {
    invoice.startsAt = salon.at.toISOString()
    if (invoice.action === 'purchase')
      invoice.expiresAt = await periodEnd(q, invoice.startsAt, invoice.months)
  }
  return invoice
}

@Injectable()
export class Subscriptions {
  constructor(@Inject(Database) private db: Database) {}

  async quote(salonId: string, actorId: string, data: Fields) {
    const choice = selection(data)
    return this.db.transaction(
      async (q) => {
        const salon = await lockedSalon(q, salonId, actorId)
        const draft = await calculateQuote(q, salon, choice)
        await q('DELETE FROM subscription_quotes WHERE salon_id=$1 AND valid_until<=statement_timestamp()', [
          salonId,
        ])
        await q(
          `INSERT INTO subscription_quotes(id,salon_id,actor_id,revision,valid_until,details)
                VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
          [draft.id, salonId, actorId, salon.billingRevision, draft.validUntil, JSON.stringify(draft)],
        )
        return draft
      },
      { ownerId: actorId, salonId },
    )
  }

  async subscribe(salonId: string, actorId: string, data: Fields, source: 'test' | 'admin') {
    const admin = source === 'admin'
    if (!admin && production) throw new ServiceUnavailableException('درگاه پرداخت هنوز فعال نیست.')
    const choice = selection(data)
    const requestId = field(data.requestId, 'شناسه درخواست', 128, 8)
    const quoteId = admin ? null : (data.quoteId ?? null)
    return this.db.transaction(
      async (q) => {
        const salon = await lockedSalon(q, salonId, actorId, admin)
        const [existing] = await q<Pick<Payment, 'plan' | 'months' | 'source'> & { quoteId: string | null }>(
          'SELECT plan, months, source, quote_id AS "quoteId" FROM payments WHERE salon_id=$1 AND actor_id=$2 AND request_id=$3',
          [salonId, actorId, requestId],
        )
        if (existing) {
          if (
            existing.plan !== choice.plan ||
            existing.months !== choice.months ||
            existing.source !== source ||
            existing.quoteId !== quoteId
          )
            throw new ConflictException('این شناسه برای درخواست دیگری استفاده شده است.')
          return current(q, salonId)
        }
        checkState(salon)
        if (admin && data.billingRevision !== salon.billingRevision) throw stale()
        const invoice = admin
          ? await grant(q, salon, choice)
          : await reviewed(q, salon, actorId, choice, data.quoteId)
        const [payment] = await q<{ id: string }>(
          `INSERT INTO payments(salon_id,actor_id,request_id,plan,months,amount,source,action,previous_plan,starts_at,expires_at,credit_used,quote_id,monthly_rate,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,statement_timestamp()) RETURNING id`,
          [
            salonId,
            actorId,
            requestId,
            invoice.plan,
            invoice.months,
            invoice.amount,
            source,
            invoice.action,
            invoice.previousPlan,
            invoice.startsAt,
            invoice.expiresAt,
            invoice.creditUsed,
            quoteId,
            rate(invoice.plan),
          ],
        )
        const schedule = invoice.action === 'downgrade'
        // Materialize any already-started successor and preserve all domain data.
        const [updated] = await q<Salon>(
          `UPDATE salons SET plan=$2,expires_at=$3,billing_version=billing_version+1,billing_credit=billing_credit-$4,
          next_plan=$5,next_expires_at=$6,next_amount=$7,next_payment_id=$8
          WHERE id=$1 RETURNING ${salonColumns}`,
          [
            salonId,
            schedule ? salon.plan : invoice.plan,
            schedule ? salon.expiresAt : invoice.expiresAt,
            invoice.creditUsed,
            schedule ? invoice.plan : null,
            schedule ? invoice.expiresAt : null,
            schedule ? invoice.amount : null,
            schedule ? payment.id : null,
          ],
        )
        if (!admin) await q('DELETE FROM subscription_quotes WHERE salon_id=$1', [salonId])
        return updated
      },
      admin ? { admin: true } : { ownerId: actorId, salonId },
    )
  }

  async cancel(salonId: string, actorId: string, data: Fields) {
    const paymentId = id(field(data.paymentId, 'شناسهٔ دوره', 36, 36))
    return this.db.transaction(
      async (q) => {
        const salon = await lockedSalon(q, salonId, actorId)
        const [payment] = await q<{ cancelled: boolean }>(
          `SELECT cancelled_at IS NOT NULL AS cancelled FROM payments
        WHERE salon_id=$1 AND id=$2 AND action='downgrade'`,
          [salonId, paymentId],
        )
        if (payment?.cancelled) return current(q, salonId)
        if (salon.scheduled?.paymentId !== paymentId) throw stale()
        const [cancelled] = await q(
          `UPDATE payments SET cancelled_at=statement_timestamp()
        WHERE id=$1 AND salon_id=$2 AND cancelled_at IS NULL AND starts_at>statement_timestamp() RETURNING id`,
          [paymentId, salonId],
        )
        if (!cancelled) throw stale()
        const [updated] = await q<Salon>(
          `UPDATE salons SET billing_credit=billing_credit+next_amount, billing_version=billing_version+1,
          next_plan=NULL,next_expires_at=NULL,next_amount=NULL,next_payment_id=NULL
          WHERE id=$1 AND next_payment_id=$2 RETURNING ${salonColumns}`,
          [salonId, paymentId],
        )
        return updated
      },
      { ownerId: actorId, salonId },
    )
  }

  async exportHistory(salonId: string, actorId: string) {
    return this.db.transaction(
      async (q) => {
        const salon = await lockedSalon(q, salonId, actorId)
        if (!hasFeature(salon, 'billingExport', salon.at.getTime()))
          throw new ForbiddenException('خروجی سوابق با اشتراک فعال بی‌نهایت در دسترس است.')
        const payments = await q<Payment>(paymentsQuery + ' WHERE salon_id=$1 ORDER BY created_at DESC', [
          salonId,
        ])
        const labels = {
          purchase: 'خرید',
          renew: 'تمدید',
          upgrade: 'ارتقا',
          downgrade: 'کاهش پلن',
          grant: 'هدیهٔ میرای',
        }
        const iso = (date: string | null) => (date ? new Date(date).toISOString() : '')
        const rows = payments.map((p) => [
          p.id,
          iso(p.createdAt),
          plans.find((t) => t.id === p.plan)!.name,
          p.action ? labels[p.action] : 'اشتراک',
          p.months || '',
          iso(p.startsAt),
          iso(p.expiresAt),
          p.amount,
          p.creditUsed,
          iso(p.cancelledAt),
        ])
        const header = [
          'شناسه',
          'زمان ثبت (UTC)',
          'پلن',
          'نوع',
          'ماه',
          'شروع (UTC)',
          'پایان (UTC)',
          'ارزش (تومان)',
          'اعتبار مصرفی (تومان)',
          'لغو (UTC)',
        ]
        return { csv: '\uFEFF' + [header, ...rows].map((row) => row.join(',')).join('\r\n') }
      },
      { ownerId: actorId, salonId },
    )
  }
}

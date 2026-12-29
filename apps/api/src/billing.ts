import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import {
  isPeriod,
  minimumGatewayToman,
  plans,
  planTotal,
  subscriptionAction,
  activePlan,
  type Plan,
  type Salon,
  type SubscriptionQuote,
} from '../../../packages/contracts/index.js'
import type { Query } from './database.js'
import { production } from './env.js'
import type { Fields } from './validation.js'

export type BillingState = Salon & { at: Date }
export type Selection = { plan: Plan; months: number }
export const rate = (id: Plan) => plans.find((p) => p.id === id)!.price

export function selection(data: Fields): Selection {
  const tier = plans.find((p) => p.id === data.plan)
  if (!tier) throw new BadRequestException('اشتراک را انتخاب کنید.')
  if (data.months !== 0 && !isPeriod(data.months)) throw new BadRequestException('مدت اشتراک درست نیست.')
  return { plan: tier.id, months: data.months }
}

export function checkState(salon: Salon) {
  if (salon.suspended) throw new ForbiddenException('برای فعال‌سازی سالن با تیم میرای تماس بگیرید.')
  if (salon.scheduled)
    throw new ConflictException('تغییر پلن در انتظار اجراست. برای انتخاب دیگر، ابتدا تغییر را لغو کنید.')
}

export async function periodEnd(q: Query, start: string, months: number, carryMs = 0) {
  const [term] = await q<{ end: Date }>(
    `SELECT ((($1::timestamptz AT TIME ZONE 'Asia/Tehran') + make_interval(months => $2))
      AT TIME ZONE 'Asia/Tehran') + $3::double precision * interval '1 millisecond' AS "end"`,
    [start, months, carryMs],
  )
  return term.end.toISOString()
}

// A purchase and every advance renewal have their own calendar boundaries.
// Charge the unused fraction of each period, rounding once to whole tomans.
// Upgrades change the price of existing time, not the number of periods.
async function upgradeAmount(q: Query, salon: BillingState, target: Plan) {
  const [result] = await q<{ amount: string }>(
    `WITH history AS (
       SELECT * FROM payments WHERE salon_id=$1 AND cancelled_at IS NULL
     ), terms AS (
       SELECT starts_at, expires_at, months, monthly_rate, created_at FROM history
       WHERE expires_at > $2 AND action IN ('purchase','renew','downgrade','grant')
         AND created_at >= coalesce((SELECT max(created_at) FROM history
           WHERE action='grant' AND previous_plan IS DISTINCT FROM plan), '-infinity')
         AND NOT (action='grant' AND previous_plan IS NOT NULL AND previous_plan<>plan)
     ), charges AS (
       SELECT months * extract(epoch FROM expires_at - greatest(starts_at,$2::timestamptz))
                     / extract(epoch FROM expires_at - starts_at) AS units,
              coalesce((SELECT h.monthly_rate FROM history h WHERE h.action='upgrade'
                        AND h.created_at > terms.created_at AND h.expires_at >= terms.expires_at
                        ORDER BY h.created_at DESC LIMIT 1),monthly_rate) AS rate
       FROM terms
     ), legacy AS (
       -- Older subscriptions and converted admin grants have no original term boundaries.
       SELECT $2::timestamptz AT TIME ZONE 'Asia/Tehran' AS start_time,
              coalesce(min(starts_at), $3::timestamptz) AT TIME ZONE 'Asia/Tehran' AS end_time
       FROM terms
     ), span AS (
       SELECT *, (extract(year FROM age(end_time,start_time))*12 +
                  extract(month FROM age(end_time,start_time)))::int AS whole FROM legacy
     ), remainder AS (
       SELECT whole + extract(epoch FROM end_time-(start_time+make_interval(months=>whole))) /
         extract(epoch FROM (start_time+make_interval(months=>whole+1))-(start_time+make_interval(months=>whole))) AS units
       FROM span WHERE end_time > start_time
     )
     SELECT round(coalesce((SELECT sum(units * greatest(0,$4::integer-rate)) FROM charges),0) +
                  coalesce((SELECT units * greatest(0,$4::integer-$5::integer) FROM remainder),0))::bigint AS amount`,
    [salon.id, salon.at, salon.expiresAt, rate(target), rate(salon.plan!)],
  )
  const amount = Number(result.amount)
  if (!Number.isSafeInteger(amount) || amount < 0) throw new BadRequestException('مبلغ اشتراک معتبر نیست.')
  return amount
}

export async function calculateQuote(
  q: Query,
  salon: BillingState,
  choice: Selection,
): Promise<SubscriptionQuote> {
  checkState(salon)
  const { plan, months } = choice
  const now = salon.at.getTime()
  const action = subscriptionAction(salon, plan, now)
  if ((action === 'upgrade') !== (months === 0))
    throw new ConflictException('نوع تغییر پلن با دورهٔ انتخابی سازگار نیست. اشتراک را دوباره بررسی کنید.')
  const previousPlan = activePlan(salon, now)
  const startsAt =
    action === 'downgrade' || action === 'renew'
      ? new Date(salon.expiresAt!).toISOString()
      : salon.at.toISOString()
  const expiresAt =
    action === 'upgrade' ? new Date(salon.expiresAt!).toISOString() : await periodEnd(q, startsAt, months)
  const amount = action === 'upgrade' ? await upgradeAmount(q, salon, plan) : planTotal(plan, months)
  // A partial credit must not strand an otherwise payable purchase below the
  // gateway minimum. Anything not used stays in the salon's balance.
  const remaining = Math.max(0, amount - salon.credit)
  const due =
    remaining > 0 && amount >= minimumGatewayToman ? Math.max(remaining, minimumGatewayToman) : remaining
  const validUntil = new Date(
    Math.min(now + 600_000, previousPlan ? new Date(salon.expiresAt!).getTime() : Infinity),
  ).toISOString()
  return {
    id: randomUUID(),
    plan,
    previousPlan,
    months,
    action,
    startsAt,
    expiresAt,
    validUntil,
    monthlyRate: rate(plan),
    amount,
    creditUsed: amount - due,
    due,
    walletDue: remaining,
    available: due === 0 || (!production && due >= minimumGatewayToman),
  }
}

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common'
import {
  activePlan,
  isSmsQuantity,
  plans,
  smsUnitPrice,
  type SmsAccount,
  type SmsPayment,
} from '../../../packages/contracts/index.js'
import { hash } from './access.js'
import type { BillingState } from './billing.js'
import { Database, type Query } from './database.js'
import { production } from './env.js'
import { spendWallet } from './wallet-ledger.js'
import { lockedSalon } from './subscriptions.js'
import { field, id, phone, type Fields } from './validation.js'

export const smsPaymentsQuery = `SELECT id, salon_id AS "salonId", quantity, unit_price AS "unitPrice",
  amount::float8 AS amount, source, gateway_ref AS "refId", created_at AS "createdAt" FROM sms_payments`

type Scope = { salonId: string; ownerId: string }
type Status = 'pending' | 'sent' | 'rejected'
type Receipt = { id: string; status: Status; free: number; paid: number }

// There is one transport for Miray. Neither its credentials nor billable units come from a salon.
export const SMS_PROVIDER = Symbol('SMS_PROVIDER')
export type SmsProvider = {
  units: (text: string) => number
  send: (message: { id: string; to: string; text: string }) => Promise<'sent' | 'rejected'>
}

// Use the actual purchased term. A new plan's rate takes effect immediately on
// upgrade, but neither an upgrade nor a future renewal restarts this month's quota.
// Anchor calendar arithmetic to the original day even after a short February.
async function balance(q: Query, salon: BillingState, history: boolean): Promise<SmsAccount> {
  const plan = activePlan(salon, salon.at.getTime())
  const allowance = plans.find((p) => p.id === plan)?.smsPerMonth ?? 0
  const [{ paid, used, reset }] = await q<{ paid: number; used: number; reset: Date }>(
    `WITH term AS (
      SELECT sms_paid, $2::timestamptz AT TIME ZONE 'Asia/Tehran' AS local_now,
        coalesce((
          SELECT coalesce(starts_at, created_at) FROM payments p
          WHERE salon_id=$1 AND cancelled_at IS NULL AND coalesce(starts_at,created_at) <= $2
            AND (action IS NULL OR action IN ('purchase','renew','downgrade')
                 OR (action='grant' AND (previous_plan IS NULL OR previous_plan=plan)))
            -- A converted grant replaces any prepaid renewals that had not
            -- started yet, without resetting the in-progress SMS month.
            AND NOT EXISTS (
              SELECT 1 FROM payments g WHERE g.salon_id=p.salon_id AND g.action='grant'
                AND g.previous_plan<>g.plan AND g.created_at>p.created_at AND g.starts_at<p.starts_at
            )
          ORDER BY starts_at DESC NULLS LAST, created_at DESC LIMIT 1
        ), created_at) AT TIME ZONE 'Asia/Tehran' AS anchor
      FROM salons WHERE id=$1
    ), months AS (
      SELECT *, (extract(year FROM local_now) - extract(year FROM anchor))::int * 12 +
        (extract(month FROM local_now) - extract(month FROM anchor))::int AS n FROM term
    ), cycle AS (
      SELECT *, CASE WHEN anchor + make_interval(months=>n) <= local_now THEN n ELSE n-1 END AS m
      FROM months
    )
    SELECT sms_paid::float8 AS paid,
      (SELECT coalesce(sum(free_units),0)::int FROM sms_usage
        WHERE salon_id=$1 AND free_units>0 AND status<>'rejected'
        AND created_at >= (anchor + make_interval(months=>m)) AT TIME ZONE 'Asia/Tehran') AS used,
      least((anchor + make_interval(months=>m+1)) AT TIME ZONE 'Asia/Tehran', $3::timestamptz) AS reset
    FROM cycle`,
    [salon.id, salon.at, salon.expiresAt],
  )
  const free = Math.max(0, allowance - used)
  return {
    free,
    paid,
    total: free + paid,
    allowance,
    resetAt: allowance ? reset.toISOString() : null,
    available: !salon.suspended,
    gatewayAvailable: !production && !salon.suspended,
    payments: history
      ? await q<SmsPayment>(smsPaymentsQuery + ' WHERE salon_id=$1 ORDER BY created_at DESC', [salon.id])
      : [],
  }
}

function ensureEnabled(salon: BillingState) {
  if (salon.suspended) throw new ForbiddenException('دسترسی این سالن موقتاً محدود است.')
}
const conflict = () => new ConflictException('این شناسه قبلاً برای درخواست دیگری استفاده شده است.')

@Injectable()
export class SmsService {
  constructor(
    @Inject(Database) private db: Database,
    @Optional() @Inject(SMS_PROVIDER) private provider?: SmsProvider,
  ) {}

  account(scope: Scope, history = true) {
    return this.db.transaction(async (q) => {
      const salon = await lockedSalon(q, scope.salonId, scope.ownerId)
      return balance(q, salon, history)
    }, scope)
  }

  async topUp(scope: Scope, data: Fields) {
    // Gateway purchases are handled exclusively by /sms/checkout and /sms/verify.
    if (data.method !== 'wallet') throw new BadRequestException('برای شارژ پیامک، روش پرداخت را انتخاب کنید.')
    const requestId = id(field(data.requestId, 'شناسهٔ درخواست', 36, 36))
    const quantity = data.quantity
    if (!isSmsQuantity(quantity)) throw new BadRequestException('تعداد پیامک معتبر نیست.')
    const { salonId, ownerId } = scope
    return this.db.transaction(async (q) => {
      const salon = await lockedSalon(q, salonId, ownerId)
      const [existing] = await q<SmsPayment>(smsPaymentsQuery + ' WHERE salon_id=$1 AND request_id=$2', [
        salonId,
        requestId,
      ])
      if (existing) {
        if (
          existing.source !== 'wallet' ||
          existing.quantity !== quantity ||
          existing.unitPrice !== data.unitPrice
        )
          throw conflict()
        return balance(q, salon, true)
      }
      ensureEnabled(salon)
      if (data.unitPrice !== smsUnitPrice)
        throw new ConflictException('قیمت پیامک تغییر کرده است. مبلغ را دوباره بررسی کنید.')
      const [order] = await q('SELECT 1 FROM sms_checkouts WHERE salon_id=$1 AND request_id=$2', [
        salonId,
        requestId,
      ])
      if (order) throw conflict()
      // The receipt amount is computed by the database from the server rate, in tomans.
      const [receipt] = await q<{ id: string; amount: number }>(
        `INSERT INTO sms_payments(salon_id,actor_id,request_id,quantity,unit_price,source)
               VALUES ($1,$2,$3,$4,$5,'wallet') RETURNING id,amount::float8 AS amount`,
        [salonId, ownerId, requestId, quantity, smsUnitPrice],
      )
      await spendWallet(q, salonId, 'sms', receipt.amount, receipt.id)
      await q('UPDATE salons SET sms_paid=sms_paid+$2 WHERE id=$1', [salonId, quantity])
      return balance(q, salon, true)
    }, scope)
  }

  // Internal dispatch only. A public caller cannot debit units, report delivery,
  // or pick a different provider. No database lock is held across network I/O.
  async send(scope: Scope, message: { requestId: string; to: string; text: string }): Promise<Receipt> {
    const provider = this.provider
    if (!provider) throw new ServiceUnavailableException('سامانهٔ ارسال پیامک هنوز متصل نیست.')
    const requestId = id(message.requestId)
    const to = phone(message.to)
    const text = field(message.text, 'متن پیامک', 4096)
    const payloadHash = hash(JSON.stringify([to, text]))
    const { salonId, ownerId } = scope
    const result = await this.db.transaction(async (q) => {
      const salon = await lockedSalon(q, salonId, ownerId)
      const [existing] = await q<Receipt & { digest: string }>(
        `SELECT id, status, free_units AS free, paid_units AS paid, payload_hash AS digest
         FROM sms_usage WHERE salon_id=$1 AND request_id=$2`,
        [salonId, requestId],
      )
      if (existing) {
        const { digest, ...receipt } = existing
        if (digest !== payloadHash) throw conflict()
        return { receipt, dispatch: false }
      }
      ensureEnabled(salon)
      const units = provider.units(text)
      if (!isSmsQuantity(units)) throw new BadRequestException('تعداد بخش‌های پیامک معتبر نیست.')
      const account = await balance(q, salon, false)
      if (units > account.total)
        throw new ConflictException('موجودی پیامک کافی نیست. ابتدا پنل پیامک را شارژ کنید.')
      const free = Math.min(account.free, units)
      const paid = units - free
      const [receipt] = await q<Receipt>(
        `INSERT INTO sms_usage(salon_id,request_id,payload_hash,free_units,paid_units,created_at)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, status, free_units AS free, paid_units AS paid`,
        [salonId, requestId, payloadHash, free, paid, salon.at],
      )
      if (paid) await q('UPDATE salons SET sms_paid=sms_paid-$2 WHERE id=$1', [salonId, paid])
      return { receipt, dispatch: true }
    }, scope)
    if (!result.dispatch) return result.receipt
    // A timeout is ambiguous. Keep the reservation until the central panel
    // confirms its outcome instead of refunding or resending the same job.
    const status = await provider.send({ id: result.receipt.id, to, text })
    return this.settle(scope, result.receipt.id, status)
  }

  async settle(scope: Scope, receiptId: string, status: 'sent' | 'rejected'): Promise<Receipt> {
    const { salonId, ownerId } = scope
    return this.db.transaction(async (q) => {
      await lockedSalon(q, salonId, ownerId)
      const [receipt] = await q<Receipt>(
        'SELECT id, status, free_units AS free, paid_units AS paid FROM sms_usage WHERE salon_id=$1 AND id=$2',
        [salonId, id(receiptId)],
      )
      if (!receipt || (receipt.status !== 'pending' && receipt.status !== status)) throw conflict()
      if (receipt.status === status) return receipt
      await q('UPDATE sms_usage SET status=$1 WHERE id=$2 AND salon_id=$3', [status, receiptId, salonId])
      if (status === 'rejected' && receipt.paid) {
        await q('UPDATE salons SET sms_paid=sms_paid+$2 WHERE id=$1', [salonId, receipt.paid])
      }
      return { ...receipt, status }
    }, scope)
  }
}

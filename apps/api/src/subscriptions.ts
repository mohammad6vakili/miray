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
  type SubscriptionCheckout,
  type SubscriptionPaid,
  type SubscriptionQuote,
  type SubscriptionVerification,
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
import { once, paymentUrl, requestPayment, verifyPayment } from './payment-gateway.js'
import { subscriptionReport } from './reports/subscriptions.js'
import { production } from './env.js'
import { spendWallet } from './wallet-ledger.js'
import { field, id, type Fields } from './validation.js'

export const paymentsQuery = `SELECT id, salon_id AS "salonId", plan, amount::float8 AS amount, months,
  created_at AS "createdAt", source, action, previous_plan AS "previousPlan", starts_at AS "startsAt",
  expires_at AS "expiresAt", credit_used::float8 AS "creditUsed", cancelled_at AS "cancelledAt", gateway_ref AS "refId" FROM payments`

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

async function reviewed(
  q: Query,
  salon: BillingState,
  actor: string,
  choice: Selection,
  quoteId: string,
  wallet: boolean,
) {
  const [row] = await q<{ details: SubscriptionQuote }>(
    `SELECT details FROM subscription_quotes WHERE id=$1 AND actor_id=$2 AND salon_id=$3
      AND revision=$4 AND valid_until>statement_timestamp()`,
    [quoteId, actor, salon.id, salon.billingRevision],
  )
  if (
    !row ||
    row.details.plan !== choice.plan ||
    row.details.months !== choice.months ||
    row.details.monthlyRate !== rate(choice.plan)
  )
    throw stale()
  const invoice = row.details
  if (!wallet) {
    if (production && invoice.due > 0) throw new ServiceUnavailableException('درگاه پرداخت هنوز فعال نیست.')
    if (!invoice.available) throw stale()
    return invoice
  }
  if (invoice.walletDue !== Math.max(0, invoice.amount - salon.credit)) throw stale()
  return { ...invoice, due: invoice.walletDue, creditUsed: invoice.amount - invoice.walletDue }
}

async function apply(
  q: Query,
  salon: BillingState,
  actorId: string,
  requestId: string,
  invoice: SubscriptionQuote | Awaited<ReturnType<typeof grant>>,
  refId: string | null,
  wallet = false,
) {
  const salonId = salon.id
  const admin = invoice.action === 'grant'
  const source = admin
    ? 'admin'
    : refId
      ? 'zarinpal_sandbox'
      : wallet && invoice.due > 0
        ? 'wallet'
        : 'credit'
  const quoteId = admin ? null : invoice.id
  if (!admin) {
    const requiresGateway = !wallet && invoice.due > 0
    if (invoice.due !== invoice.amount - invoice.creditUsed || requiresGateway !== Boolean(refId))
      throw stale()
  }
  // A purchase starts at settlement, not when the customer first opened the invoice.
  if (invoice.action === 'purchase' || invoice.action === 'upgrade') {
    invoice.startsAt = salon.at.toISOString()
    if (invoice.action === 'purchase')
      invoice.expiresAt = await periodEnd(q, invoice.startsAt, invoice.months)
  }
  const [payment] = await q<{ id: string }>(
    `INSERT INTO payments(salon_id,actor_id,request_id,plan,months,amount,source,action,previous_plan,starts_at,expires_at,credit_used,quote_id,monthly_rate,gateway_ref,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,statement_timestamp()) RETURNING id`,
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
      admin ? rate(invoice.plan) : invoice.monthlyRate,
      refId,
    ],
  )
  if (!admin && source === 'wallet') await spendWallet(q, salonId, 'subscription', invoice.due, payment.id)
  const schedule = invoice.action === 'downgrade' && Date.parse(invoice.startsAt) > salon.at.getTime()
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
}

type Order = {
  id: string
  request_id: string
  revision: string
  details: SubscriptionQuote
  authority: string
  state: 'pending' | 'paid' | 'review' | 'cancelled' | 'failed'
  ref_id: string | null
}

async function settled(
  q: Query,
  salonId: string,
  actorId: string,
  quoteId: string,
): Promise<SubscriptionPaid> {
  const [p] = await q<Payment>(paymentsQuery + ' WHERE salon_id=$1 AND actor_id=$2 AND quote_id=$3', [
    salonId,
    actorId,
    quoteId,
  ])
  if (
    !p ||
    !p.action ||
    p.action === 'grant' ||
    !p.startsAt ||
    !p.expiresAt ||
    p.source === 'test' ||
    p.source === 'admin'
  )
    throw stale()
  const salon = await current(q, salonId)
  return {
    status: 'paid',
    salon,
    receipt: {
      source: p.source,
      plan: p.plan,
      action: p.action,
      salonName: salon.name,
      paid: p.amount - p.creditUsed,
      creditUsed: p.creditUsed,
      refId: p.refId,
      startsAt: new Date(p.startsAt).toISOString(),
      expiresAt: new Date(p.expiresAt).toISOString(),
    },
  }
}

const reused = () => new ConflictException('این شناسه برای درخواست دیگری استفاده شده است.')
const redirect = (checkoutId: string, authority: string): SubscriptionCheckout => ({
  status: 'redirect',
  checkoutId,
  url: paymentUrl(authority),
})

@Injectable()
export class Subscriptions {
  private readonly starting = new Map<string, Promise<SubscriptionCheckout>>()
  private readonly verifying = new Map<string, Promise<SubscriptionVerification>>()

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

  async subscribe(salonId: string, actorId: string, data: Fields, source: 'admin') {
    if (source !== 'admin') throw new ForbiddenException()
    return this.db.transaction((q) => this.grantByAdmin(q, salonId, actorId, data), { admin: true })
  }

  // The initial grant must commit or roll back with its salon and owner.
  async grantByAdmin(q: Query, salonId: string, actorId: string, data: Fields) {
    const choice = selection(data)
    const requestId = field(data.requestId, 'شناسه درخواست', 128, 8)
    const salon = await lockedSalon(q, salonId, actorId, true)
    const [existing] = await q<Pick<Payment, 'plan' | 'months' | 'source'>>(
      'SELECT plan, months, source FROM payments WHERE salon_id=$1 AND actor_id=$2 AND request_id=$3',
      [salonId, actorId, requestId],
    )
    if (existing) {
      if (existing.plan !== choice.plan || existing.months !== choice.months || existing.source !== 'admin')
        throw reused()
      return current(q, salonId)
    }
    checkState(salon)
    if (data.billingRevision !== salon.billingRevision) throw stale()
    return apply(q, salon, actorId, requestId, await grant(q, salon, choice), null)
  }

  async checkout(
    salonId: string,
    actorId: string,
    data: Fields,
    origin: string,
  ): Promise<SubscriptionCheckout> {
    if (data.method !== undefined && data.method !== 'gateway' && data.method !== 'wallet')
      throw new BadRequestException('روش پرداخت معتبر نیست.')
    const wallet = data.method === 'wallet'
    const choice = selection(data)
    const requestId = field(data.requestId, 'شناسه درخواست', 128, 8)
    const quoteId = id(field(data.quoteId, 'شناسهٔ پیش‌فاکتور', 36, 36))
    const key = JSON.stringify([salonId, actorId, choice, requestId, quoteId, wallet, origin])

    // Check both before and after the network call. Never hold a salon lock
    // while waiting for the gateway, or send a second authority to the customer.
    const prepare = (authority?: string) =>
      this.db.transaction<SubscriptionCheckout | SubscriptionQuote>(
        async (q) => {
          const salon = await lockedSalon(q, salonId, actorId)
          const [payment] = await q<Pick<Payment, 'plan' | 'months' | 'source'> & { quote_id: string }>(
            'SELECT quote_id,plan,months,source FROM payments WHERE salon_id=$1 AND actor_id=$2 AND request_id=$3',
            [salonId, actorId, requestId],
          )
          if (payment) {
            if (
              payment.quote_id !== quoteId ||
              payment.plan !== choice.plan ||
              payment.months !== choice.months ||
              (payment.source !== 'credit' && (payment.source === 'wallet') !== wallet)
            )
              throw reused()
            return settled(q, salonId, actorId, quoteId)
          }
          checkState(salon)
          const invoice = await reviewed(q, salon, actorId, choice, quoteId, wallet)
          const [order] = await q<Order>(
            'SELECT * FROM subscription_checkouts WHERE salon_id=$1 AND actor_id=$2 AND (id=$3 OR request_id=$4)',
            [salonId, actorId, quoteId, requestId],
          )
          if (order) {
            if (wallet || order.id !== quoteId || order.request_id !== requestId) throw reused()
            if (order.state !== 'pending') throw stale()
            return redirect(quoteId, order.authority)
          }
          if (wallet || invoice.due === 0) {
            await apply(q, salon, actorId, requestId, invoice, null, wallet)
            return settled(q, salonId, actorId, quoteId)
          }
          if (!authority) return invoice
          await q(
            `INSERT INTO subscription_checkouts(id,salon_id,actor_id,request_id,revision,details,authority)
        VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)`,
            [quoteId, salonId, actorId, requestId, salon.billingRevision, JSON.stringify(invoice), authority],
          )
          return redirect(quoteId, authority)
        },
        { ownerId: actorId, salonId },
      )

    return once(this.starting, key, async () => {
      const result = await prepare()
      if ('status' in result) return result
      const callback = new URL('/dashboard/subscription', origin)
      callback.searchParams.set('salonId', salonId)
      callback.searchParams.set('checkoutId', quoteId)
      const plan = plans.find((p) => p.id === choice.plan)!
      const authority = await requestPayment(result.due, callback.href, 'اشتراک ' + plan.name + ' میرای')
      const ready = await prepare(authority)
      if (!('status' in ready)) throw stale()
      return ready
    })
  }

  async verify(salonId: string, actorId: string, data: Fields): Promise<SubscriptionVerification> {
    if (production) throw new ServiceUnavailableException('درگاه پرداخت هنوز فعال نیست.')
    const checkoutId = id(field(data.checkoutId, 'شناسهٔ پرداخت', 36, 36))
    const authority = field(data.authority, 'شناسهٔ تراکنش', 128)
    if (data.status !== 'OK' && data.status !== 'NOK')
      throw new BadRequestException('وضعیت پرداخت معتبر نیست.')

    const reconcile = (refId?: string | null) =>
      this.db.transaction<SubscriptionVerification | { due: number }>(
        async (q) => {
          const salon = await lockedSalon(q, salonId, actorId)
          const [order] = await q<Order>(
            'SELECT * FROM subscription_checkouts WHERE id=$1 AND salon_id=$2 AND actor_id=$3',
            [checkoutId, salonId, actorId],
          )
          if (!order) throw new NotFoundException('درخواست پرداخت پیدا نشد.')
          if (order.authority !== authority)
            throw new ConflictException('شناسهٔ تراکنش با این درخواست مطابقت ندارد.')
          if (order.state === 'paid') return settled(q, salonId, actorId, checkoutId)
          if (order.state === 'review') return { status: 'review', refId: order.ref_id! }
          const update = (state: Order['state']) =>
            q(
              'UPDATE subscription_checkouts SET state=$2,ref_id=$3,updated_at=statement_timestamp() WHERE id=$1',
              [checkoutId, state, refId ?? null],
            )
          if (data.status === 'NOK') {
            if (order.state === 'pending') await update('cancelled')
            return { status: 'cancelled' }
          }
          const invoice = order.details
          if (refId === undefined) return { due: invoice.due }
          if (refId === null) {
            await update('failed')
            return { status: 'failed' }
          }
          // Crossing the exact paid-through boundary while at the bank is not a
          // competing plan change. A full new term is still owed; a prorated
          // upgrade for time that has expired needs manual reconciliation.
          const endedDuringPayment =
            (invoice.action === 'renew' || invoice.action === 'downgrade') &&
            salon.plan === invoice.previousPlan &&
            salon.expiresAt &&
            new Date(salon.expiresAt).getTime() === Date.parse(invoice.startsAt) &&
            Date.parse(invoice.startsAt) <= salon.at.getTime()
          if (
            salon.suspended ||
            salon.scheduled ||
            salon.billingRevision !== String(order.revision) ||
            salon.credit < invoice.creditUsed ||
            (!endedDuringPayment && activePlan(salon, salon.at.getTime()) !== invoice.previousPlan)
          ) {
            await update('review')
            return { status: 'review', refId }
          }
          if (endedDuringPayment) {
            invoice.startsAt = salon.at.toISOString()
            invoice.expiresAt = await periodEnd(q, invoice.startsAt, invoice.months)
          }
          await apply(q, salon, actorId, order.request_id, invoice, refId)
          await update('paid')
          return settled(q, salonId, actorId, checkoutId)
        },
        { ownerId: actorId, salonId },
      )

    const key = JSON.stringify([salonId, actorId, checkoutId, authority, data.status])
    return once(this.verifying, key, async () => {
      const order = await reconcile()
      if ('status' in order) return order
      const result = await reconcile(await verifyPayment(order.due, authority))
      if (!('status' in result)) throw stale()
      return result
    })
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
    const { salon, payments } = await this.db.transaction(
      async (q) => {
        const salon = await lockedSalon(q, salonId, actorId)
        if (!hasFeature(salon, 'billingExport', salon.at.getTime()))
          throw new ForbiddenException('خروجی اکسل سوابق با اشتراک فعال بی‌نهایت در دسترس است.')
        const payments = await q<Payment>(
          paymentsQuery + ' WHERE salon_id=$1 ORDER BY created_at DESC, id DESC',
          [salonId],
        )
        return { salon, payments }
      },
      { ownerId: actorId, salonId },
    )
    // Release the salon lock before formatting and compressing the workbook.
    return subscriptionReport(salon, payments, salon.at)
  }
}

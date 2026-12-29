import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { Request } from 'express'
import {
  isSmsQuantity,
  smsUnitPrice,
  type SmsCheckout,
  type SmsVerification,
} from '../../../packages/contracts/index.js'
import { Access, paymentOrigin } from './access.js'
import { Database, type Query } from './database.js'
import { production } from './env.js'
import { once, paymentUrl, requestPayment, verifyPayment } from './payment-gateway.js'
import { lockedSalon } from './subscriptions.js'
import { field, id, type Fields } from './validation.js'

const notFound = () => new NotFoundException('درخواست پرداخت پیدا نشد.')
export const mismatch = () => new ConflictException('این تراکنش با درخواست پرداخت مطابقت ندارد.')
const suspended = () => new ForbiddenException('پرداخت برای این سالن موقتاً در دسترس نیست.')
export const ensureGateway = () => {
  if (production) throw new ServiceUnavailableException('درگاه پرداخت هنوز فعال نیست.')
}
export const redirect = (checkoutId: string, authority: string) =>
  ({ status: 'redirect', checkoutId, url: paymentUrl(authority) }) as const

function callback(data: Fields) {
  ensureGateway()
  const checkoutId = id(field(data.checkoutId, 'شناسهٔ پرداخت', 36, 36))
  const authority = field(data.authority, 'شناسهٔ تراکنش', 36, 36)
  if (data.status !== 'OK' && data.status !== 'NOK') throw new BadRequestException('وضعیت پرداخت معتبر نیست.')
  return { checkoutId, authority, cancelled: data.status === 'NOK' }
}

type Attempt = {
  id: string
  authority: string
  state: 'pending' | 'failed' | 'cancelled' | 'paid' | 'review'
  ref_id: string | null
}
// Check the stored order before any network call. Re-read it under the salon
// lock after verification, so simultaneous callbacks settle at most once.
export async function verify<T extends { status: string }>(
  authority: string,
  reconcile: (ref?: string | null) => Promise<T | { due: number }>,
) {
  const first = await reconcile()
  if ('status' in first) return first
  const result = await reconcile(await verifyPayment(first.due, authority))
  if (!('status' in result)) throw mismatch()
  return result
}

@Controller('salons/:id/sms')
export class SmsPaymentsController {
  private readonly starting = new Map<string, Promise<SmsCheckout>>()

  constructor(
    @Inject(Database) private db: Database,
    @Inject(Access) private access: Access,
  ) {}

  @Post('checkout')
  async checkout(
    @Req() req: Request,
    @Param('id') salonId: string,
    @Body() data: Fields,
  ): Promise<SmsCheckout> {
    const { user } = await this.access.own(req, salonId)
    ensureGateway()
    const requestId = id(field(data.requestId, 'شناسهٔ درخواست', 36, 36))
    const quantity = data.quantity
    if (!isSmsQuantity(quantity)) throw new BadRequestException('تعداد پیامک معتبر نیست.')
    if (data.unitPrice !== smsUnitPrice)
      throw new ConflictException('قیمت پیامک تغییر کرده است. مبلغ را دوباره بررسی کنید.')
    const checkoutId = randomUUID()
    const prepare = (authority?: string) =>
      this.db.transaction<SmsCheckout | null>(
        async (q) => {
          const salon = await lockedSalon(q, salonId, user.id)
          const [existing] = await q<Attempt & { quantity: number; unit_price: number }>(
            'SELECT * FROM sms_checkouts WHERE salon_id=$1 AND request_id=$2',
            [salonId, requestId],
          )
          if (existing) {
            if (existing.quantity !== quantity || existing.unit_price !== smsUnitPrice) throw mismatch()
            if (existing.state === 'paid') return { status: 'paid' }
            if (existing.state !== 'pending')
              throw new ConflictException('برای پرداخت دوباره، درخواست تازه‌ای ثبت کنید.')
            if (salon.suspended) throw suspended()
            return redirect(existing.id, existing.authority)
          }
          if (salon.suspended) throw suspended()
          if (
            (await q('SELECT 1 FROM sms_payments WHERE salon_id=$1 AND request_id=$2', [salonId, requestId]))
              .length
          )
            throw mismatch()
          if (!authority) return null
          await q(
            `INSERT INTO sms_checkouts(id,salon_id,actor_id,request_id,quantity,unit_price,authority)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [checkoutId, salonId, user.id, requestId, quantity, smsUnitPrice, authority],
          )
          return redirect(checkoutId, authority)
        },
        { salonId, ownerId: user.id },
      )
    const key = JSON.stringify([salonId, user.id, requestId, quantity, paymentOrigin(req)])
    return once(this.starting, key, async () => {
      const existing = await prepare()
      if (existing) return existing
      const url = new URL('/dashboard/sms', paymentOrigin(req))
      url.searchParams.set('salonId', salonId)
      url.searchParams.set('checkoutId', checkoutId)
      const ready = await prepare(
        await requestPayment(quantity * smsUnitPrice, url.href, 'شارژ پنل پیامک میرای'),
      )
      if (!ready) throw mismatch()
      return ready
    })
  }

  @Post('verify')
  async confirm(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user } = await this.access.own(req, salonId)
    const { checkoutId, authority, cancelled } = callback(data)
    return verify<SmsVerification>(authority, (ref) =>
      this.db.transaction(
        async (q) => {
          await lockedSalon(q, salonId, user.id)
          const [order] = await q<Attempt & { request_id: string; quantity: number; unit_price: number }>(
            'SELECT * FROM sms_checkouts WHERE id=$1 AND salon_id=$2 AND actor_id=$3',
            [checkoutId, salonId, user.id],
          )
          if (!order) throw notFound()
          if (order.authority !== authority) throw mismatch()
          if (order.state === 'paid') return { status: 'paid' }
          if (!cancelled && ref === undefined) return { due: order.quantity * order.unit_price }
          if (!ref) {
            const status = cancelled ? 'cancelled' : 'failed'
            await q("UPDATE sms_checkouts SET state=$2 WHERE id=$1 AND state='pending'", [checkoutId, status])
            return { status }
          }
          await q(
            `INSERT INTO sms_payments(salon_id,actor_id,request_id,quantity,unit_price,source,gateway_ref)
         VALUES($1,$2,$3,$4,$5,'zarinpal_sandbox',$6)`,
            [salonId, user.id, order.request_id, order.quantity, order.unit_price, ref],
          )
          await q(`UPDATE sms_checkouts SET state='paid',ref_id=$2 WHERE id=$1`, [checkoutId, ref])
          await q('UPDATE salons SET sms_paid=sms_paid+$2 WHERE id=$1', [salonId, order.quantity])
          return { status: 'paid' }
        },
        { salonId, ownerId: user.id },
      ),
    )
  }
}

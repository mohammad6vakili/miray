import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Injectable,
  NotFoundException,
  Param,
  Post,
  Req,
} from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { Request } from 'express'
import {
  minimumGatewayToman,
  salonProvider,
  walletMaxAmount,
  type WalletDeposit,
  type WalletDepositCheckout,
  type WalletDepositResult,
  type WalletDeposits,
} from '../../../packages/contracts/index.js'
import { Access, paymentOrigin } from './access.js'
import { ensureGateway, mismatch, redirect, verify } from './checkout.js'
import { Database, type Query } from './database.js'
import { production } from './env.js'
import { once, requestPayment } from './payment-gateway.js'
import { lockedSalon } from './subscriptions.js'
import { field, id, type Fields } from './validation.js'
import { moveFunds, walletBalance, walletDepositDescription } from './wallet-ledger.js'

type Wallet = { userId: string; salonId?: string; view?: 'customer' | 'provider' }
type Order = WalletDeposit & { authority: string }
const columns = 'id,amount::float8 AS amount,state AS status,ref_id AS "refId",created_at AS "createdAt"'
const where = 'actor_id=$1 AND salon_id IS NOT DISTINCT FROM $2::uuid'
const keys = ({ userId, salonId }: Wallet) => [userId, salonId ?? null]
const missing = () => new NotFoundException('درخواست واریز پیدا نشد.')

function scope({ userId, salonId }: Wallet) {
  return salonId ? { walletUserId: userId, ownerId: userId, salonId } : { walletUserId: userId }
}

async function personalBalance(q: Query, userId: string) {
  const [balance] = await q<{ available: number }>(
    `SELECT coalesce(sum(amount),0)::float8 AS available
     FROM wallet_deposits WHERE actor_id=$1 AND salon_id IS NULL AND state='paid'`,
    [userId],
  )
  return balance
}

@Injectable()
export class WalletDepositService {
  private readonly starting = new Map<string, Promise<WalletDepositCheckout>>()

  constructor(@Inject(Database) private db: Database) {}

  async details(wallet: Wallet, suspended = false): Promise<WalletDeposits> {
    return this.db.transaction(
      async (q) => {
        const { available } = wallet.salonId
          ? await walletBalance(q, wallet.salonId)
          : await personalBalance(q, wallet.userId)
        const deposits = await q<WalletDeposit>(
          `SELECT ${columns} FROM wallet_deposits WHERE ${where}
         ${wallet.salonId ? "AND state<>'paid'" : ''}
         ORDER BY created_at DESC,id DESC LIMIT 50`,
          keys(wallet),
        )
        return { available, deposits, gatewayAvailable: !production && !suspended }
      },
      scope(wallet),
      'repeatable read',
    )
  }

  async checkout(req: Request, wallet: Wallet, data: Fields): Promise<WalletDepositCheckout> {
    ensureGateway()
    const requestId = id(field(data.requestId, 'شناسهٔ درخواست', 36, 36))
    const amount = data.amount
    if (
      typeof amount !== 'number' ||
      !Number.isSafeInteger(amount) ||
      amount < minimumGatewayToman ||
      amount > walletMaxAmount
    )
      throw new BadRequestException('مبلغ واریز را به تومان و در بازهٔ مجاز وارد کنید.')

    const checkoutId = randomUUID()
    const origin = paymentOrigin(req)
    const prepare = (authority?: string) =>
      this.db.transaction<WalletDepositCheckout | null>(async (q) => {
        if (wallet.salonId) {
          const salon = await lockedSalon(q, wallet.salonId, wallet.userId)
          if (salon.suspended) throw new ForbiddenException('واریز به کیف پول این سالن فعلاً در دسترس نیست.')
        }
        async function existing() {
          const [order] = await q<Order & { salon_id: string | null }>(
            `SELECT ${columns},authority,salon_id FROM wallet_deposits
           WHERE actor_id=$1 AND request_id=$2`,
            [wallet.userId, requestId],
          )
          if (!order) return null
          if (order.amount !== amount || order.salon_id !== (wallet.salonId ?? null)) throw mismatch()
          if (order.status === 'paid') return { status: 'paid' as const, amount, refId: order.refId! }
          if (order.status !== 'pending')
            throw new ConflictException('برای واریز دوباره، درخواست تازه‌ای ثبت کنید.')
          return redirect(order.id, order.authority)
        }
        const previous = await existing()
        if (previous || !authority) return previous
        const [inserted] = await q(
          `INSERT INTO wallet_deposits(id,actor_id,salon_id,request_id,amount,authority)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT(actor_id,request_id) DO NOTHING RETURNING id`,
          [checkoutId, ...keys(wallet), requestId, amount, authority],
        )
        return inserted ? redirect(checkoutId, authority) : existing()
      }, scope(wallet))

    return once(this.starting, JSON.stringify([...keys(wallet), requestId, amount, origin]), async () => {
      const existing = await prepare()
      if (existing) return existing
      const callback = new URL(wallet.salonId ? '/dashboard/wallet' : '/dashboard/account/wallet', origin)
      if (wallet.view) callback.searchParams.set('as', wallet.view)
      if (wallet.salonId) callback.searchParams.set('salonId', wallet.salonId)
      callback.searchParams.set('depositId', checkoutId)
      const description = wallet.salonId
        ? 'افزایش موجودی کیف پول سالن میرای'
        : 'افزایش موجودی کیف پول شخصی میرای'
      const order = await prepare(await requestPayment(amount, callback.href, description))
      if (!order) throw mismatch()
      return order
    })
  }

  async confirm(wallet: Wallet, data: Fields): Promise<WalletDepositResult> {
    ensureGateway()
    const checkoutId = id(field(data.checkoutId, 'شناسهٔ پرداخت', 36, 36))
    const fromGateway = data.status !== undefined || data.authority !== undefined
    if (fromGateway && data.status !== 'OK' && data.status !== 'NOK')
      throw new BadRequestException('وضعیت پرداخت معتبر نیست.')

    const params = [...keys(wallet), checkoutId]
    const select = `SELECT ${columns},authority FROM wallet_deposits WHERE ${where} AND id=$3`
    const [saved] = await this.db.scoped(scope(wallet))<Order>(select, params)
    if (!saved) throw missing()
    if (fromGateway && data.authority !== saved.authority) throw mismatch()
    const cancelled = data.status === 'NOK'

    return verify<WalletDepositResult>(saved.authority, (ref) =>
      this.db.transaction(async (q) => {
        if (wallet.salonId) await lockedSalon(q, wallet.salonId, wallet.userId)
        else await q('SELECT id FROM users WHERE id=$1 FOR UPDATE', [wallet.userId])

        const [order] = await q<Order>(select + ' FOR UPDATE', params)
        if (!order) throw missing()
        const { amount, refId } = order
        if (order.status === 'paid') return { status: 'paid', amount, refId }
        if (!cancelled && ref === undefined) return { due: amount }
        if (!ref) {
          const status = cancelled ? 'cancelled' : 'failed'
          await q("UPDATE wallet_deposits SET state=$2 WHERE id=$1 AND state='pending'", [checkoutId, status])
          return { status, amount, refId: null }
        }

        if (wallet.salonId)
          await moveFunds(q, wallet.salonId, 'deposit', amount, checkoutId, walletDepositDescription, ref)
        else {
          const { available } = await personalBalance(q, wallet.userId)
          if (!Number.isSafeInteger(available + amount))
            throw new ConflictException('مبلغ از ظرفیت کیف پول بیشتر است.')
        }
        await q("UPDATE wallet_deposits SET state='paid',ref_id=$2 WHERE id=$1", [checkoutId, ref])
        return { status: 'paid', amount, refId: ref }
      }, scope(wallet)),
    )
  }
}

@Controller('me/wallet')
export class PersonalWalletController {
  constructor(
    @Inject(WalletDepositService) private deposits: WalletDepositService,
    @Inject(Access) private access: Access,
  ) {}

  private async wallet(req: Request, providerView = false): Promise<Wallet> {
    const { user, tenantId, customer, salons } = await this.access.session(req)
    if (!tenantId || user.isAdmin)
      throw new ForbiddenException('برای استفاده از کیف پول شخصی از آدرس سالن وارد شوید.')
    const view = customer ? 'customer' : providerView && salonProvider(salons[0]) ? 'provider' : undefined
    return { userId: user.id, view }
  }

  @Get()
  async details(@Req() req: Request) {
    return this.deposits.details(await this.wallet(req))
  }

  @Post('checkout')
  async checkout(@Req() req: Request, @Body() data: Fields) {
    return this.deposits.checkout(req, await this.wallet(req, data.as === 'provider'), data)
  }

  @Post('verify')
  async confirm(@Req() req: Request, @Body() data: Fields) {
    return this.deposits.confirm(await this.wallet(req), data)
  }
}

@Controller('salons/:id/wallet/deposits')
export class SalonDepositsController {
  constructor(
    @Inject(WalletDepositService) private deposits: WalletDepositService,
    @Inject(Access) private access: Access,
  ) {}

  @Get()
  async details(@Req() req: Request, @Param('id') salonId: string) {
    const { user, salon } = await this.access.own(req, salonId)
    return this.deposits.details({ userId: user.id, salonId: salon.id }, salon.suspended)
  }

  @Post('checkout')
  async checkout(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user, salon } = await this.access.own(req, salonId)
    return this.deposits.checkout(req, { userId: user.id, salonId: salon.id }, data)
  }

  @Post('verify')
  async confirm(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const { user, salon } = await this.access.own(req, salonId)
    return this.deposits.confirm({ userId: user.id, salonId: salon.id }, data)
  }
}

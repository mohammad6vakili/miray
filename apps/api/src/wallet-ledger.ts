import { BadRequestException, ConflictException } from '@nestjs/common'
import type { WalletBalance, WalletEntry } from '../../../packages/contracts/index.js'
import type { Query } from './database.js'

export const balanceColumns = `coalesce(sum(available_delta),0)::float8 AS available,
  coalesce(sum(held_delta),0)::float8 AS held`
export const walletDepositDescription = 'افزایش موجودی آنلاین'

export async function walletBalance(q: Query, salonId: string) {
  const [balance] = await q<WalletBalance>(
    'SELECT ' + balanceColumns + ' FROM wallet_entries WHERE salon_id=$1',
    [salonId],
  )
  return balance
}

// Every caller holds the salon row lock for the entire business transaction.
// A failed receipt, payout transition or movement rolls back the entire change.
export async function moveFunds(
  q: Query,
  salonId: string,
  kind: WalletEntry['kind'],
  amount: number,
  referenceId: string,
  description: string,
  refId: string | null = null,
) {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new BadRequestException('مبلغ معتبر نیست.')
  const { available, held } = await walletBalance(q, salonId)
  if (['hold', 'subscription', 'sms'].includes(kind) && amount > available)
    throw new ConflictException('موجودی قابل استفادهٔ کیف پول کافی نیست.')
  if (['release', 'withdrawal'].includes(kind) && amount > held)
    throw new ConflictException('مبلغ این برداشت در کیف پول کنار گذاشته نشده است.')
  if ((kind === 'customer' || kind === 'deposit') && !Number.isSafeInteger(available + held + amount))
    throw new ConflictException('مبلغ از ظرفیت کیف پول بیشتر است.')
  await q(
    `INSERT INTO wallet_entries(salon_id,kind,amount,reference_id,description,ref_id)
      VALUES($1,$2,$3,$4,$5,$6)`,
    [salonId, kind, amount, referenceId, description, refId],
  )
}

export function spendWallet(
  q: Query,
  salonId: string,
  kind: 'subscription' | 'sms',
  amount: number,
  paymentId: string,
) {
  return moveFunds(
    q,
    salonId,
    kind,
    amount,
    paymentId,
    kind === 'sms' ? 'شارژ پنل پیامک' : 'پرداخت اشتراک میرای',
  )
}

'use client'

import Link from 'next/link'
import { useEffect, useId, useState } from 'react'
import { CreditCard, RefreshCw, Wallet } from 'lucide-react'
import { formatNumber, type WalletBalance } from '@/lib/api'
import { Skeleton } from './Skeleton'
import s from './PaymentMethods.module.css'

export type PaymentMethod = 'gateway' | 'wallet'

type PaymentWallet = {
  balance: WalletBalance | null | undefined
  loading: boolean
  reload: () => void
}

export function usePaymentMethod(
  wallet: PaymentWallet | undefined,
  walletDue: number,
  gatewayAvailable: boolean,
) {
  const [choice, choose] = useState<PaymentMethod>('gateway')
  const reload = wallet?.reload
  const balance = wallet?.loading ? undefined : wallet?.balance && wallet.balance.available

  // Recheck the shared balance whenever a payment is opened or requoted.
  useEffect(() => {
    reload?.()
  }, [reload, walletDue])

  const method = gatewayAvailable ? choice : 'wallet'
  const enough = balance != null && balance >= walletDue
  return {
    method,
    choose,
    gatewayAvailable,
    balance,
    enough,
    ready: method === 'wallet' ? enough : gatewayAvailable,
    retry: reload,
  }
}

export function PaymentMethods({
  payment,
  busy,
  pending = false,
}: {
  payment: ReturnType<typeof usePaymentMethod>
  busy: boolean
  pending?: boolean
}) {
  const name = useId()
  const { method, choose, gatewayAvailable, balance, enough, retry } = payment
  const checking = pending || balance === undefined
  return (
    <fieldset className={s.methods} disabled={busy || pending} aria-busy={checking}>
      <legend>روش پرداخت</legend>
      <div className={s.options}>
        <label className={s.option}>
          <input
            type="radio"
            name={name}
            value="wallet"
            checked={!pending && method === 'wallet'}
            disabled={!enough}
            onChange={() => choose('wallet')}
          />
          <Wallet size={17} aria-hidden />
          کیف پول سالن
          <span aria-live="polite">
            {checking ? (
              <Skeleton width="70%" height={11} />
            ) : balance === null ? (
              'موجودی نامشخص'
            ) : (
              formatNumber(balance) + ' تومان موجودی'
            )}
          </span>
        </label>
        {(pending || gatewayAvailable) && (
          <label className={s.option}>
            <input
              type="radio"
              name={name}
              value="gateway"
              checked={!pending && method === 'gateway'}
              onChange={() => choose('gateway')}
            />
            <CreditCard size={17} aria-hidden />
            زرین‌پال
            <span>پرداخت با کارت بانکی</span>
          </label>
        )}
      </div>
      <div
        className={s.feedback}
        role="status"
        aria-label={checking ? 'در حال دریافت موجودی کیف پول' : undefined}
      >
        {checking ? (
          <Skeleton width="58%" height={11} />
        ) : balance === null ? (
          <button type="button" className={s.retry} onClick={retry} disabled={busy}>
            <RefreshCw size={14} aria-hidden /> دریافت دوبارهٔ موجودی
          </button>
        ) : !enough ? (
          <p>موجودی کیف پول کافی نیست. {!busy && <Link href="/dashboard/wallet">مشاهدهٔ کیف پول</Link>}</p>
        ) : null}
      </div>
    </fieldset>
  )
}

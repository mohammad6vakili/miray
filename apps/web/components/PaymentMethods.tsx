'use client'

import Link from 'next/link'
import { useEffect, useId, useState } from 'react'
import { CreditCard, RefreshCw, Wallet } from 'lucide-react'
import { api, formatNumber, type WalletBalance } from '@/lib/api'
import s from './PaymentMethods.module.css'

export type PaymentMethod = 'gateway' | 'wallet'

export function usePaymentMethod(salonId: string | undefined, walletDue: number, gatewayAvailable: boolean) {
  const [choice, choose] = useState<PaymentMethod>('gateway')
  const [balance, setBalance] = useState<number | null>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    setBalance(undefined)
    if (!salonId) return
    const controller = new AbortController()
    api<WalletBalance>('/salons/' + salonId + '/wallet/balance', 'GET', undefined, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setBalance(result.available)
      })
      .catch(() => {
        if (!controller.signal.aborted) setBalance(null)
      })
    return () => controller.abort()
  }, [salonId, walletDue, attempt])

  const method = gatewayAvailable ? choice : 'wallet'
  const enough = balance != null && balance >= walletDue
  return {
    method,
    choose,
    gatewayAvailable,
    balance,
    enough,
    ready: method === 'wallet' ? enough : gatewayAvailable,
    retry: () => setAttempt((n) => n + 1),
  }
}

export function PaymentMethods({
  payment,
  busy,
}: {
  payment: ReturnType<typeof usePaymentMethod>
  busy: boolean
}) {
  const name = useId()
  const { method, choose, gatewayAvailable, balance, enough, retry } = payment
  return (
    <fieldset className={s.methods} disabled={busy}>
      <legend>روش پرداخت</legend>
      <div className={s.options}>
        <label className={s.option}>
          <input
            type="radio"
            name={name}
            value="wallet"
            checked={method === 'wallet'}
            disabled={!enough}
            onChange={() => choose('wallet')}
          />
          <Wallet size={17} aria-hidden />
          کیف پول سالن
          <span aria-live="polite">
            {balance === undefined
              ? 'دریافت موجودی…'
              : balance === null
                ? 'موجودی نامشخص'
                : formatNumber(balance) + ' تومان موجودی'}
          </span>
        </label>
        {gatewayAvailable && (
          <label className={s.option}>
            <input
              type="radio"
              name={name}
              value="gateway"
              checked={method === 'gateway'}
              onChange={() => choose('gateway')}
            />
            <CreditCard size={17} aria-hidden />
            زرین‌پال
            <span>پرداخت با کارت بانکی</span>
          </label>
        )}
      </div>
      {balance === null ? (
        <button type="button" className={s.retry} onClick={retry}>
          <RefreshCw size={14} aria-hidden /> دریافت دوبارهٔ موجودی
        </button>
      ) : balance !== undefined && !enough ? (
        <p className={s.warning}>
          موجودی کیف پول کافی نیست. {!busy && <Link href="/dashboard/wallet">مشاهدهٔ کیف پول</Link>}
        </p>
      ) : null}
    </fieldset>
  )
}

'use client'

import { usePathname } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { api, type Salon, type SmsAccount } from '@/lib/api'
import { handleFailure, usePeriodEnd } from '../shared'
import s from '../dashboard.module.css'

function useAccount(salon: Salon | null) {
  const withHistory = usePathname() === '/dashboard/sms'
  const [account, setAccount] = useState<SmsAccount>()
  const [hasHistory, setHasHistory] = useState(false)
  const [error, setError] = useState(false)
  const reading = useRef<AbortController>(null)
  const salonId = salon?.id

  const reload = useCallback(async () => {
    if (!salonId) return
    reading.current?.abort()
    const controller = new AbortController()
    reading.current = controller
    setError(false)
    try {
      const path = '/salons/' + salonId + (withHistory ? '/sms' : '/sms/balance')
      const next = await api<SmsAccount>(path, 'GET', undefined, controller.signal)
      if (controller.signal.aborted) return
      setAccount(next)
      setHasHistory(withHistory)
    } catch (err) {
      if (!controller.signal.aborted) {
        handleFailure(err)
        setError(true)
      }
    }
  }, [salonId, withHistory])

  useEffect(() => {
    if (!salonId) return
    // Skip the request when React immediately cleans up this mount.
    let active = true
    queueMicrotask(() => {
      if (active) void reload()
    })
    window.addEventListener('focus', reload)
    return () => {
      active = false
      window.removeEventListener('focus', reload)
      reading.current?.abort()
    }
  }, [reload, salonId, salon?.billingRevision, salon?.suspended])

  // A multi-month plan can refresh its free allowance while this tab stays open.
  usePeriodEnd(account?.resetAt, reload)

  function purchased(next: SmsAccount) {
    // Never let an earlier read replace the balance and receipt confirmed at checkout.
    reading.current?.abort()
    setError(false)
    setAccount(next)
    setHasHistory(true)
  }

  const retry = error && (
    <button type="button" onClick={reload} className={s.textAction}>
      <RefreshCw size={16} /> دریافت دوبارهٔ موجودی
    </button>
  )
  // The summary endpoint always returns an empty array, even for a salon with purchases.
  const payments = hasHistory ? account?.payments : undefined
  return { account, payments, error, retry, reload, purchased }
}

const SmsContext = createContext<ReturnType<typeof useAccount> | null>(null)

export function SmsProvider({ salon, children }: { salon: Salon | null; children: ReactNode }) {
  const value = useAccount(salon)
  return <SmsContext.Provider value={value}>{children}</SmsContext.Provider>
}

export function useSmsBalance() {
  const balance = useContext(SmsContext)
  if (!balance) throw new Error('Missing SMS context')
  return balance
}

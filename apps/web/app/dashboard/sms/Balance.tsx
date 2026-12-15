import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, MessageSquareText, RefreshCw } from 'lucide-react'
import { api, type Salon, type SmsAccount } from '@/lib/api'
import { fa, handleFailure, Loading, usePeriodEnd } from '../shared'
import s from '../dashboard.module.css'
import m from './Sms.module.css'

export function useSmsAccount(salon: Salon, summary = false) {
  const [account, setAccount] = useState<SmsAccount>()
  const [error, setError] = useState(false)
  const reading = useRef<AbortController>(null)
  const path = '/salons/' + salon.id + '/sms' + (summary ? '/balance' : '')

  const reload = useCallback(async () => {
    reading.current?.abort()
    const controller = new AbortController()
    reading.current = controller
    setError(false)
    try {
      const next = await api<SmsAccount>(path, 'GET', undefined, controller.signal)
      if (!controller.signal.aborted) setAccount(next)
    } catch (err) {
      if (!controller.signal.aborted) {
        handleFailure(err)
        setError(true)
      }
    }
  }, [path])

  useEffect(() => {
    reload()
    window.addEventListener('focus', reload)
    return () => {
      window.removeEventListener('focus', reload)
      reading.current?.abort()
    }
  }, [reload, salon.billingRevision])

  // A multi-month plan can refresh its free allowance while the page stays open.
  usePeriodEnd(account?.resetAt, reload)

  function purchased(next: SmsAccount) {
    // An older balance request must never replace the confirmed payment result.
    reading.current?.abort()
    setError(false)
    setAccount(next)
  }

  const retry = error && (
    <button type="button" onClick={reload} className={s.textAction}>
      <RefreshCw size={16} /> دریافت دوبارهٔ موجودی
    </button>
  )
  return { account, retry, purchased }
}

export function SmsWidget({ salon }: { salon: Salon }) {
  const { account, retry } = useSmsAccount(salon, true)
  return (
    <section className={s.panel + ' ' + m.widget}>
      <div className={s.row}>
        <span className={s.icon + ' ' + s.rose}>
          <MessageSquareText size={20} />
        </span>
        <div>
          <h2>موجودی پیامک</h2>
          {retry ||
            (account ? (
              <div className={m.counter}>
                <strong>{fa(account.total)} پیامک</strong>
                <span className={s.subtle}>
                  {fa(account.free)} رایگان · {fa(account.paid)} خریداری‌شده
                </span>
              </div>
            ) : (
              <Loading />
            ))}
        </div>
      </div>
      <Link className={s.textAction} href="/dashboard/sms">
        {salon.suspended ? 'مشاهدهٔ سوابق' : 'شارژ پیامک'} <ChevronLeft size={17} />
      </Link>
    </section>
  )
}

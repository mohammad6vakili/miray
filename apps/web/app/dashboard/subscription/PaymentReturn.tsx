'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useEffectEvent, useState } from 'react'
import { CircleAlert, CircleMinus, RefreshCw } from 'lucide-react'
import { Skeleton } from '@/components/Skeleton'
import {
  api,
  ApiError,
  persianDigits,
  type SmsVerification,
  type SubscriptionPaid,
  type SubscriptionVerification,
} from '@/lib/api'
import { platformSiteLink } from '@/lib/salon-routes'
import { Dialog, handleFailure, useDashboard } from '../shared'
import s from '../dashboard.module.css'
import b from './Subscription.module.css'

const messages = {
  checking: ['در حال بررسی پرداخت', 'لطفاً تا دریافت نتیجهٔ پرداخت صبر کنید.'],
  cancelled: [
    'پرداخت لغو شد',
    'اشتراک سالن تغییری نکرد. هر زمان خواستید می‌توانید دوباره پلن را انتخاب کنید.',
  ],
  failed: ['پرداخت تأیید نشد', 'درگاه پرداخت این تراکنش را تأیید نکرد.'],
  invalid: [
    'اطلاعات پرداخت معتبر نیست',
    'این لینک با درخواست پرداخت سالن مطابقت ندارد. برای پیگیری با تیم میرای تماس بگیرید.',
  ],
  retry: [
    'نتیجهٔ پرداخت هنوز مشخص نیست',
    'لطفاً دوباره پرداخت نکنید. با بررسی مجدد، وضعیت همین تراکنش را از درگاه می‌گیریم.',
  ],
  review: [
    'پرداخت نیاز به بررسی دارد',
    'پرداخت تأیید شد، اما در این فاصله اشتراک سالن تغییر کرده است. شماره پیگیری را برای تیم میرای بفرستید.',
  ],
}

type ReturnProps = { salonId: string } & (
  | { kind?: 'subscription'; success: (payment: SubscriptionPaid) => void }
  | { kind: 'sms'; success: () => void }
)

export function PaymentReturn(props: ReturnProps) {
  const { workspaceOrigin } = useDashboard()
  const { salonId, kind = 'subscription' } = props
  const query = useSearchParams()
  const checkoutId = query.get('checkoutId')
  const ownerSalon = query.get('salonId')
  const authority = query.get('Authority')
  const status = query.get('Status')
  const [state, setState] = useState<keyof typeof messages>('checking')
  const [refId, setRefId] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [minimized, setMinimized] = useState(false)
  const confirmed = useEffectEvent((result: SubscriptionPaid | SmsVerification) => {
    if (props.kind === 'sms') props.success()
    else if ('receipt' in result) props.success(result)
    else setState('invalid')
  })
  const busy = state === 'checking'
  const [title, text] = messages[state]
  const description =
    kind === 'sms' && (state === 'cancelled' || state === 'failed')
      ? 'موجودی پیامک سالن تغییری نکرد. هر زمان خواستید می‌توانید دوباره پنل را شارژ کنید.'
      : text

  useEffect(() => {
    if (!checkoutId || ownerSalon !== salonId || !authority || (status !== 'OK' && status !== 'NOK')) {
      setState('invalid')
      return
    }
    const controller = new AbortController()
    api<SubscriptionVerification | SmsVerification>(
      '/salons/' + salonId + '/' + kind + '/verify',
      'POST',
      { checkoutId, authority, status },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return
        if (result.status === 'paid') return confirmed(result)
        if (result.status === 'review') setRefId(result.refId)
        setState(result.status)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        handleFailure(err)
        setState(err instanceof ApiError && [400, 403, 404, 409].includes(err.status) ? 'invalid' : 'retry')
      })
    return () => controller.abort()
  }, [checkoutId, salonId, ownerSalon, authority, status, attempt, kind])

  function retry() {
    setMinimized(false)
    setState('checking')
    setAttempt((n) => n + 1)
  }

  function close() {
    // Keep the original return URL available for retry even after dismissing the sheet.
    if (state === 'retry') return setMinimized(true)
    if (!busy) window.history.replaceState(null, '', '/dashboard/' + kind)
  }
  if (minimized)
    return (
      <div className={b.retry} role="status">
        <p>{description}</p>
        <button type="button" className={s.textAction} onClick={retry}>
          <RefreshCw size={16} /> بررسی دوبارهٔ پرداخت
        </button>
      </div>
    )
  return (
    <Dialog title={title} busy={busy} close={close}>
      <div className={b.result} role="status">
        {busy ? (
          <Skeleton width={40} height={40} radius="50%" />
        ) : (
          <span className={s.icon + ' ' + s.rose} aria-hidden>
            {state === 'cancelled' ? <CircleMinus /> : <CircleAlert />}
          </span>
        )}
        <p>{description}</p>
        {refId && (
          <strong>
            شماره پیگیری <bdi>{persianDigits(refId)}</bdi>
          </strong>
        )}
      </div>
      {busy ? (
        <Skeleton height={44} radius={12} />
      ) : (
        <div className={s.actions}>
          {state === 'retry' ? (
            <button type="button" className={s.primary + ' ' + s.grow} onClick={retry}>
              <RefreshCw size={16} /> بررسی دوبارهٔ پرداخت
            </button>
          ) : state === 'review' || state === 'invalid' ? (
            <Link className={s.primary + ' ' + s.grow} href={platformSiteLink('/contact', workspaceOrigin)}>
              تماس با تیم میرای
            </Link>
          ) : (
            <button type="button" className={s.primary + ' ' + s.grow} onClick={close}>
              {kind === 'sms' ? 'بازگشت به پنل پیامک' : 'بازگشت به اشتراک'}
            </button>
          )}
        </div>
      )}
    </Dialog>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { ArrowLeft, Check, CircleAlert, LockKeyhole, ReceiptText, RefreshCw } from 'lucide-react'
import { AppVersion } from '@/components/AppVersion'
import { Brand } from '@/components/Brand'
import { Skeleton } from '@/components/Skeleton'
import {
  api,
  ApiError,
  formatNumber,
  persianDigits,
  type CustomerInvoice,
  type CustomerCheckout,
  type CustomerVerification,
} from '@/lib/api'
import s from './payment.module.css'

type Callback = { checkoutId: string; authority: string; status: string }
const messages = {
  loading: ['در حال دریافت صورتحساب', ''],
  checking: ['در حال بررسی پرداخت', 'لطفاً تا دریافت نتیجهٔ پرداخت منتظر بمانید.'],
  ready: ['پرداخت به سالن', ''],
  paid: ['پرداخت موفق بود', 'رسید شما ثبت شد. کد پیگیری را نزد خود نگه دارید.'],
  review: [
    'پرداخت نیاز به بررسی دارد',
    'برای این صورتحساب یک پرداخت دیگر هم ثبت شده است. کد پیگیری زیر را به تیم میرای اعلام کنید.',
  ],
  cancelled: ['پرداخت لغو شد', 'برای پرداخت می‌توانید دوباره وارد درگاه شوید.'],
  failed: ['پرداخت تأیید نشد', 'مبلغ این صورتحساب هنوز پرداخت نشده است.'],
  retry: ['نتیجهٔ پرداخت مشخص نیست', 'لطفاً دوباره پرداخت نکنید. وضعیت همین تراکنش را بررسی کنید.'],
  unavailable: ['پرداخت در دسترس نیست', 'برای پیگیری این صورتحساب با سالن تماس بگیرید.'],
  invalid: ['لینک پرداخت معتبر نیست', 'لطفاً لینک درست را از سالن دریافت کنید.'],
  invalidReturn: [
    'اطلاعات پرداخت معتبر نیست',
    'اگر وجهی از حسابتان کسر شده، برای پیگیری با تیم میرای تماس بگیرید.',
  ],
  offline: ['صورتحساب دریافت نشد', 'اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.'],
}
type Stage = keyof typeof messages
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i

export function Payment({ id, callback }: { id: string; callback: Callback | null }) {
  const path = '/pay/' + id
  const [invoice, setInvoice] = useState<CustomerInvoice>()
  const [stage, setStage] = useState<Stage>(callback ? 'checking' : 'loading')
  const [attempt, setAttempt] = useState(0)
  const [redirecting, setRedirecting] = useState(false)

  useEffect(() => {
    if (!uuid.test(id)) {
      setStage('invalid')
      return
    }
    if (
      callback &&
      (!uuid.test(callback.checkoutId) ||
        !/^S[a-zA-Z0-9]{35}$/.test(callback.authority) ||
        !['OK', 'NOK'].includes(callback.status))
    ) {
      setStage('invalidReturn')
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const result = callback
          ? await api<CustomerVerification>(path + '/verify', 'POST', callback, signal)
          : null
        const details = await api<CustomerInvoice>(path, 'GET', undefined, signal)
        if (signal.aborted) return
        if (result && 'refId' in result) {
          setInvoice({ ...details, refId: result.refId })
          setStage(result.status)
        } else {
          setInvoice(details)
          setStage(details.refId ? 'paid' : !details.available ? 'unavailable' : (result?.status ?? 'ready'))
        }
      } catch (err) {
        if (signal.aborted) return
        const invalid = err instanceof ApiError && [400, 403, 404, 409].includes(err.status)
        setStage(callback ? (invalid ? 'invalidReturn' : 'retry') : invalid ? 'invalid' : 'offline')
      }
    }
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', restore)
    void load()
    return () => {
      controller.abort()
      window.removeEventListener('pageshow', restore)
    }
  }, [attempt, callback, id, path])

  async function pay() {
    if (!invoice || redirecting) return
    setRedirecting(true)
    try {
      const result = await api<CustomerCheckout>(path + '/checkout', 'POST')
      if (result.status === 'redirect') {
        window.location.assign(result.url)
        return
      }
      setInvoice({ ...invoice, refId: result.refId })
      setStage('paid')
    } catch (err) {
      if (err instanceof ApiError && [403, 404, 409].includes(err.status)) setStage('unavailable')
    }
    setRedirecting(false)
  }

  const [title, description] = messages[stage]
  const busy = stage === 'loading' || stage === 'checking'
  const payable = stage === 'ready' || stage === 'cancelled' || stage === 'failed'
  const Icon = stage === 'paid' ? Check : stage === 'ready' ? ReceiptText : CircleAlert
  return (
    <main className={s.shell}>
      <Brand />
      <section className={s.ticket} aria-labelledby="title" aria-busy={busy}>
        <header aria-live="polite">
          <span className={s.seal} data-state={stage}>
            {busy ? <Skeleton height="100%" radius="50%" /> : <Icon size={26} aria-hidden="true" />}
          </span>
          <h1 id="title">{title}</h1>
          {description && <p>{description}</p>}
        </header>
        {(busy || invoice) && (
          <>
            <dl className={s.details}>
              <div>
                <dt>سالن</dt>
                <dd>{invoice ? <bdi>{invoice.salonName}</bdi> : <Skeleton width={92} />}</dd>
              </div>
              <div>
                <dt>شرح</dt>
                <dd>{invoice ? <bdi>{invoice.description}</bdi> : <Skeleton width={146} />}</dd>
              </div>
              {invoice?.refId && (
                <div>
                  <dt>کد پیگیری</dt>
                  <dd>
                    <bdi dir="ltr">{persianDigits(invoice.refId)}</bdi>
                  </dd>
                </div>
              )}
            </dl>
            <div className={s.total}>
              <span>{invoice?.refId ? 'مبلغ پرداختی' : 'مبلغ صورتحساب'}</span>
              <strong>
                {invoice ? (
                  <>
                    {formatNumber(invoice.amount)} <small>تومان</small>
                  </>
                ) : (
                  <Skeleton width={126} height={18} />
                )}
              </strong>
            </div>
          </>
        )}
        {busy && <Skeleton height={46} radius={12} className={s.pendingAction} />}
        {payable && (
          <button className={s.action} disabled={redirecting} onClick={pay}>
            {redirecting ? (
              'در حال انتقال به درگاه…'
            ) : (
              <>
                پرداخت با زرین‌پال
                <ArrowLeft size={17} />
              </>
            )}
          </button>
        )}
        {(stage === 'retry' || stage === 'offline') && (
          <button
            className={s.action}
            onClick={() => {
              setStage(callback ? 'checking' : 'loading')
              setAttempt((n) => n + 1)
            }}
          >
            <RefreshCw size={16} />
            {callback ? 'بررسی دوبارهٔ پرداخت' : 'تلاش دوباره'}
          </button>
        )}
        {(stage === 'review' || stage === 'invalidReturn') && (
          <a className={s.action} href="/contact">
            تماس با تیم میرای
          </a>
        )}
      </section>
      {(payable || stage === 'loading') && (
        <p className={s.note}>
          <LockKeyhole size={14} />
          اطلاعات کارت را فقط در درگاه پرداخت وارد کنید.
        </p>
      )}
      <AppVersion />
    </main>
  )
}

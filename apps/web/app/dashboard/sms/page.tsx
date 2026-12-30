'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ChevronDown, Clock3, Plus, ReceiptText, Send, Wallet } from 'lucide-react'
import { Accordion } from '@/components/Accordion'
import { PaymentMethods, usePaymentMethod } from '@/components/PaymentMethods'
import { useWalletBalance } from '../wallet/Balance'
import { FieldError } from '@/components/Controls'
import { Input } from '@/components/Inputs'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import {
  activePlan,
  api,
  ApiError,
  englishDigits,
  isSmsQuantity,
  persianDigits,
  smsMaxQuantity,
  smsTotal,
  smsUnitPrice,
  type Salon,
  type SmsAccount,
  type SmsCheckout,
  type SmsPayment,
} from '@/lib/api'
import { date, dateTime, Dialog, fa, handleFailure, PageTitle, useDashboard } from '../shared'
import { PaymentReturn } from '../subscription/PaymentReturn'
import { SuccessMark } from '../subscription/PaymentSuccess'
import success from '../subscription/PaymentSuccess.module.css'
import { useSmsBalance } from './Balance'
import s from '../dashboard.module.css'
import receipt from '../subscription/Subscription.module.css'
import m from './Sms.module.css'

const money = (n: number) => fa(n) + ' تومان'
const presets = [200, 500, 1_000, 2_000] as const

function Balance({ account, salon }: { account?: SmsAccount; salon: Salon }) {
  const { total, free, paid, allowance = 0, resetAt } = account ?? {}
  const renews =
    resetAt && salon.expiresAt && (salon.scheduled || Date.parse(resetAt) < Date.parse(salon.expiresAt))
  return (
    <section className={s.panel + ' ' + m.balance} aria-busy={!account}>
      <div className={m.heading}>
        <div>
          <h2>موجودی پیامک</h2>
          <div className={m.amount} aria-live="polite" aria-atomic="true">
            <strong>{total === undefined ? <Skeleton width="2em" height="0.8em" /> : fa(total)}</strong> پیامک
          </div>
        </div>
        <span className={m.plane} aria-hidden>
          <Send size={29} strokeWidth={1.7} />
        </span>
      </div>
      <div className={m.breakdown}>
        <div>
          <span>سهمیهٔ رایگان این ماه</span>
          <strong>
            {free === undefined ? <Skeleton width={58} /> : fa(free)}
            {allowance > 0 && <span> از {fa(allowance)}</span>}
          </strong>
        </div>
        {!account && activePlan(salon) && <Skeleton className={m.meter} height={6} />}
        {allowance > 0 && free !== undefined && (
          <div className={m.meter} aria-hidden>
            <span style={{ width: (free / allowance) * 100 + '%' }} />
          </div>
        )}
        <div>
          <span>
            خریداری‌شده <span className={m.permanent}>بدون انقضا</span>
          </span>
          <strong>{paid === undefined ? <Skeleton width={40} /> : fa(paid)}</strong>
        </div>
      </div>
      <div className={m.note}>
        {!account ? (
          <SkeletonGroup className={m.pendingNote} label="در حال دریافت موجودی پیامک">
            <p>
              <Skeleton width="84%" />
            </p>
            <span>
              <Skeleton width="60%" />
            </span>
          </SkeletonGroup>
        ) : resetAt ? (
          <>
            <p>
              {free
                ? 'اول پیامک‌های رایگان مصرف می‌شوند.'
                : paid
                  ? 'سهمیهٔ رایگان تمام شده و از شارژ شما کم می‌شود.'
                  : 'موجودی تمام شده است. برای ارسال، پنل را شارژ کنید.'}
            </p>
            <div>
              <Clock3 size={15} aria-hidden />
              <span>
                {renews ? 'سهمیهٔ بعدی از ' : 'پایان اعتبار سهمیه در '}
                <time dateTime={resetAt}>{dateTime(resetAt)}</time>
              </span>
            </div>
          </>
        ) : (
          <p>با اشتراک فعال، هر ماه متناسب با پلن سالن پیامک رایگان می‌گیرید.</p>
        )}
      </div>
    </section>
  )
}

function readQuantity(input: string) {
  const text = englishDigits(input.trim())
  if (!/^(?:\d+|\d{1,3}(?:[٬,]\d{3})+)$/.test(text)) return 0
  const count = Number(text.replace(/[٬,]/g, ''))
  return isSmsQuantity(count) ? count : 0
}

function TopUp({
  salon,
  account,
  paid,
}: {
  salon: Salon
  account?: SmsAccount
  paid: (message: string) => void
}) {
  const { purchased, reload } = useSmsBalance()
  const [input, setInput] = useState(String(presets[0]))
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const quantityInput = useRef<HTMLInputElement>(null)
  const request = useRef<{ quantity: number; requestId: string }>(null)
  const quantity = readQuantity(input)
  const amount = quantity ? money(smsTotal(quantity)) : '—'
  const disabled = salon.suspended || !account?.available
  const funds = useWalletBalance()
  const payment = usePaymentMethod(
    review ? funds : undefined,
    quantity ? smsTotal(quantity) : 0,
    !!account?.gatewayAvailable,
  )

  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return
      submitting.current = false
      setBusy(false)
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || disabled) return
    if (!quantity) {
      quantityInput.current?.focus()
      return
    }
    setReview(true)
  }

  async function charge() {
    if (!quantity || busy || disabled || submitting.current || !payment.ready) return
    submitting.current = true
    setBusy(true)
    try {
      // Keep the same key if the connection drops after the server records a top-up.
      if (request.current?.quantity !== quantity) {
        request.current = { quantity, requestId: crypto.randomUUID() }
      }
      const path = '/salons/' + salon.id + '/sms'
      const data = { ...request.current, unitPrice: smsUnitPrice }
      if (payment.method === 'wallet') {
        purchased(await api<SmsAccount>(path + '/top-up', 'POST', { ...data, method: 'wallet' }))
        void funds.reload()
      } else {
        const next = await api<SmsCheckout>(path + '/checkout', 'POST', data)
        if (next.status === 'redirect') {
          window.location.assign(next.url)
          return
        }
        await reload()
      }
      request.current = null
      setReview(false)
      paid(fa(quantity) + ' پیامک به موجودی سالن اضافه شد.')
    } catch (err) {
      handleFailure(err)
      if (payment.method === 'wallet') void funds.reload()
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        setReview(false)
        request.current = null
        if (err.status === 409) void reload()
      }
    }
    submitting.current = false
    setBusy(false)
  }

  return (
    <section className={s.panel + ' ' + m.purchase}>
      <div className={s.row}>
        <span className={s.icon + ' ' + s.violet}>
          <Wallet size={20} />
        </span>
        <h2>شارژ پنل پیامک</h2>
      </div>
      <form className={m.form} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span className={s.between}>
            تعداد پیامک
            <span className={s.subtle}>هر پیامک {money(smsUnitPrice)}</span>
          </span>
          <Input
            ref={quantityInput}
            required
            inputMode="numeric"
            autoComplete="off"
            name="quantity"
            value={input}
            placeholder="مثلاً ۳۰۰"
            onChange={(event) => setInput(event.currentTarget.value)}
            aria-invalid={!quantity}
            aria-describedby={!quantity ? 'sms-error' : undefined}
            disabled={busy || salon.suspended}
          />
          <FieldError
            id="sms-error"
            message={
              !quantity ? 'تعداد پیامک را به‌صورت عدد صحیح بین ۱ و ' + fa(smsMaxQuantity) + ' وارد کنید.' : ''
            }
          />
        </label>
        <div className={m.presets} role="group" aria-label="انتخاب سریع تعداد پیامک">
          {presets.map((n) => (
            <button
              key={n}
              type="button"
              className={s.secondary}
              aria-pressed={quantity === n}
              disabled={busy || salon.suspended}
              onClick={() => setInput(String(n))}
            >
              {fa(n)}
            </button>
          ))}
        </div>
        <div className={m.total}>
          <span>مبلغ پرداخت</span>
          <strong aria-live="polite">{amount}</strong>
        </div>
        {!account ? (
          <Skeleton height="var(--control-height)" radius="var(--control-radius)" />
        ) : disabled ? (
          <p>شارژ پیامک برای این سالن موقتاً غیرفعال است.</p>
        ) : (
          <button type="submit" className={s.primary} disabled={busy}>
            <Plus size={18} aria-hidden /> شارژ پیامک
          </button>
        )}
      </form>
      {review && !disabled && (
        <Dialog title="تأیید شارژ پیامک" busy={busy} close={() => setReview(false)}>
          <div className={s.stack}>
            <p className={s.subtle}>این خرید برای «{salon.name}» است و جدا از اشتراک سالن ثبت می‌شود.</p>
            <div className={s.review}>
              <div>
                <span>تعداد پیامک</span>
                <strong>{fa(quantity)}</strong>
              </div>
              <div>
                <span>مبلغ نهایی</span>
                <strong>{amount}</strong>
              </div>
            </div>
            <PaymentMethods payment={payment} busy={busy} />
            <div className={s.actions}>
              <button type="button" className={s.secondary} disabled={busy} onClick={() => setReview(false)}>
                انصراف
              </button>
              <button
                type="button"
                className={s.primary + ' ' + s.grow}
                disabled={busy || !payment.ready}
                onClick={charge}
              >
                {busy ? 'در حال ثبت…' : payment.method === 'wallet' ? 'پرداخت از کیف پول' : 'پرداخت آنلاین'}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  )
}

function History({ payments }: { payments?: SmsPayment[] }) {
  return (
    <section className={s.panel + ' ' + m.history}>
      <div className={s.row}>
        <span className={s.icon + ' ' + m.receiptIcon}>
          <ReceiptText size={20} />
        </span>
        <h2>سوابق شارژ پیامک</h2>
      </div>
      {!payments ? (
        <SkeletonGroup label="در حال دریافت سوابق شارژ پیامک" className={m.pendingReceipt}>
          <div className={s.grow}>
            <Skeleton width="min(130px, 80%)" />
            <div className={s.subtle}>
              <Skeleton width="min(90px, 62%)" />
            </div>
          </div>
          <Skeleton width={84} />
          <Skeleton width={16} />
        </SkeletonGroup>
      ) : (
        !payments.length && <p className={m.empty}>بعد از اولین شارژ، رسید پرداخت را اینجا می‌بینید.</p>
      )}
      {payments?.map((item) => (
        <Accordion
          key={item.id}
          className={receipt.record}
          triggerClassName={receipt.recordTrigger}
          title={
            <>
              <span>
                <strong>شارژ {fa(item.quantity)} پیامک</strong>
                <time className={s.subtle} dateTime={item.createdAt}>
                  {date(item.createdAt)}
                </time>
              </span>
              <span>
                <strong>{money(item.amount)}</strong>
              </span>
              <ChevronDown size={17} aria-hidden />
            </>
          }
        >
          <dl className={s.details + ' ' + receipt.receipt}>
            <div>
              <dt>زمان ثبت</dt>
              <dd>{dateTime(item.createdAt)}</dd>
            </div>
            <div>
              <dt>هزینهٔ هر پیامک</dt>
              <dd>{money(item.unitPrice)}</dd>
            </div>
            <div>
              <dt>روش پرداخت</dt>
              <dd>
                {item.source === 'wallet'
                  ? 'کیف پول سالن'
                  : item.source === 'zarinpal_sandbox' || item.source === 'gateway'
                    ? 'آنلاین'
                    : 'بدون برداشت بانکی'}
              </dd>
            </div>
            {item.refId && (
              <div>
                <dt>شماره پیگیری</dt>
                <dd dir="ltr">{persianDigits(item.refId)}</dd>
              </div>
            )}
            <div>
              <dt>شناسهٔ پرداخت</dt>
              <dd dir="ltr">{item.id}</dd>
            </div>
          </dl>
        </Accordion>
      ))}
    </section>
  )
}

export default function Sms() {
  const { salon } = useDashboard()
  const { account, retry, payments, reload } = useSmsBalance()
  const query = useSearchParams()
  const [message, setMessage] = useState('')
  const checking = query.has('checkoutId') && !message

  function confirmed() {
    window.history.replaceState(null, '', '/dashboard/sms')
    setMessage('شارژ پنل پیامک با موفقیت ثبت شد.')
    void reload()
  }

  if (!salon) return null
  return (
    <>
      <PageTitle title="پنل پیامک" />
      <div className={s.stack}>
        {checking && (
          <PaymentReturn key={query.toString()} kind="sms" salonId={salon.id} success={confirmed} />
        )}
        {message && (
          <Dialog title="پرداخت موفق" close={() => setMessage('')}>
            <div className={success.summary}>
              <SuccessMark />
              <h3>{message}</h3>
              <p>جزئیات پرداخت در سوابق شارژ پیامک ثبت شده است.</p>
            </div>
            <button type="button" className={s.primary + ' ' + s.full} onClick={() => setMessage('')}>
              متوجه شدم
            </button>
          </Dialog>
        )}
        {retry}
        {(account || !retry) && (
          <>
            <div className={m.cards}>
              <Balance account={account} salon={salon} />
              {!checking && <TopUp key={salon.id} salon={salon} account={account} paid={setMessage} />}
            </div>
            {(payments || !retry) && <History payments={payments} />}
          </>
        )}
      </div>
    </>
  )
}

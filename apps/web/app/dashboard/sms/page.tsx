'use client'

import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import { ChevronDown, Clock3, MessageSquareText, Plus, ReceiptText, Send, Wallet } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError } from '@/components/Controls'
import { Input } from '@/components/Inputs'
import {
  api,
  ApiError,
  englishDigits,
  isSmsQuantity,
  smsMaxQuantity,
  smsTotal,
  smsUnitPrice,
  type Salon,
  type SmsAccount,
  type SmsPayment,
} from '@/lib/api'
import { date, dateTime, fa, handleFailure, Loading, Notice, PageTitle, useDashboard } from '../shared'
import { useSmsBalance } from './Balance'
import s from '../dashboard.module.css'
import receipt from '../subscription/Subscription.module.css'
import m from './Sms.module.css'

const money = (n: number) => fa(n) + ' تومان'
const presets = [100, 250, 500, 1000]

function Balance({ account, salon }: { account: SmsAccount; salon: Salon }) {
  const { total, free, paid, allowance, resetAt } = account
  const renews =
    resetAt && salon.expiresAt && (salon.scheduled || Date.parse(resetAt) < Date.parse(salon.expiresAt))
  return (
    <section className={s.panel + ' ' + m.balance}>
      <div className={m.heading}>
        <div>
          <h2>موجودی پیامک</h2>
          <div className={m.amount} aria-live="polite" aria-atomic="true">
            <strong>{fa(total)}</strong> پیامک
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
            {fa(free)}
            {allowance > 0 && <span> از {fa(allowance)}</span>}
          </strong>
        </div>
        {allowance > 0 && (
          <div className={m.meter} aria-hidden>
            <span style={{ width: (free / allowance) * 100 + '%' }} />
          </div>
        )}
        <div>
          <span>
            خریداری‌شده <span className={m.permanent}>بدون انقضا</span>
          </span>
          <strong>{fa(paid)}</strong>
        </div>
      </div>
      <div className={m.note}>
        {resetAt ? (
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

function TopUp({ salon, available }: { salon: Salon; available: boolean }) {
  const { purchased } = useSmsBalance()
  const [input, setInput] = useState(String(presets[0]))
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState('')
  const quantityInput = useRef<HTMLInputElement>(null)
  const request = useRef<{ quantity: number; requestId: string }>(null)
  const quantity = readQuantity(input)
  const amount = quantity ? money(smsTotal(quantity)) : '—'
  const disabled = salon.suspended || !available

  function select(next: string) {
    setInput(next)
    setSuccess('')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || disabled) return
    if (!quantity) {
      quantityInput.current?.focus()
      return
    }
    setSuccess('')
    setReview(true)
  }

  async function charge() {
    if (!quantity || busy || disabled) return
    setBusy(true)
    try {
      // Keep the same key if the connection drops after the server records a top-up.
      if (request.current?.quantity !== quantity) {
        request.current = { quantity, requestId: crypto.randomUUID() }
      }
      const next = await api<SmsAccount>('/salons/' + salon.id + '/sms/top-up', 'POST', {
        ...request.current,
        unitPrice: smsUnitPrice,
      })
      purchased(next)
      request.current = null
      setSuccess(fa(quantity) + ' پیامک به موجودی سالن اضافه شد.')
      setReview(false)
    } catch (err) {
      handleFailure(err)
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        setReview(false)
        request.current = null
      }
    } finally {
      setBusy(false)
    }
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
            onChange={(event) => select(event.currentTarget.value)}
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
              onClick={() => select(String(n))}
            >
              {fa(n)}
            </button>
          ))}
        </div>
        <div className={m.total}>
          <span>مبلغ پرداخت</span>
          <strong aria-live="polite">{amount}</strong>
        </div>
        {salon.suspended ? (
          <p>شارژ پیامک برای این سالن موقتاً غیرفعال است.</p>
        ) : !available ? (
          <p>
            درگاه پرداخت هنوز فعال نیست. برای شارژ با{' '}
            <Link className={s.textAction} href="/contact">
              تیم میرای
            </Link>{' '}
            تماس بگیرید.
          </p>
        ) : (
          <button type="submit" className={s.primary} disabled={busy}>
            <Plus size={18} aria-hidden /> شارژ پیامک
          </button>
        )}
        {success && <Notice kind="success">{success}</Notice>}
      </form>
      {review && !disabled && (
        <ConfirmDialog
          title="تأیید شارژ پیامک"
          icon={MessageSquareText}
          description={
            <>
              {fa(quantity)} پیامک به موجودی «{salon.name}» اضافه می‌شود. هزینهٔ این شارژ جدا از اشتراک سالن
              است.
            </>
          }
          preview={
            <>
              <strong>مبلغ نهایی {amount}</strong>
              <br />
              ثبت بدون برداشت بانکی انجام می‌شود.
            </>
          }
          confirmLabel="تأیید شارژ"
          busy={busy}
          onCancel={() => setReview(false)}
          onConfirm={charge}
        />
      )}
    </section>
  )
}

function History({ payments }: { payments: SmsPayment[] }) {
  return (
    <section className={s.panel + ' ' + m.history}>
      <div className={s.row}>
        <span className={s.icon + ' ' + m.receiptIcon}>
          <ReceiptText size={20} />
        </span>
        <h2>سوابق شارژ پیامک</h2>
      </div>
      {!payments.length && <p className={m.empty}>بعد از اولین شارژ، رسید پرداخت را اینجا می‌بینید.</p>}
      {payments.map((item) => (
        <details key={item.id} className={receipt.record}>
          <summary>
            <div>
              <strong>شارژ {fa(item.quantity)} پیامک</strong>
              <time className={s.subtle} dateTime={item.createdAt}>
                {date(item.createdAt)}
              </time>
            </div>
            <div>
              <strong>{money(item.amount)}</strong>
            </div>
            <ChevronDown size={17} />
          </summary>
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
              <dt>شناسهٔ پرداخت</dt>
              <dd dir="ltr">{item.id}</dd>
            </div>
          </dl>
        </details>
      ))}
    </section>
  )
}

export default function Sms() {
  const { salon } = useDashboard()
  const { account, retry, payments } = useSmsBalance()
  if (!salon) return null
  return (
    <>
      <PageTitle title="پنل پیامک" />
      <div className={s.stack}>
        {retry}
        {account ? (
          <>
            <div className={m.cards}>
              <Balance account={account} salon={salon} />
              <TopUp salon={salon} available={account.available} />
            </div>
            {payments ? <History payments={payments} /> : !retry && <Loading />}
          </>
        ) : (
          !retry && <Loading />
        )}
      </div>
    </>
  )
}

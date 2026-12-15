'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowUpLeft,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronLeft,
  Crown,
  Download,
  MessageSquareText,
  Minus,
  ReceiptText,
  RefreshCw,
  Wallet,
} from 'lucide-react'
import {
  api,
  ApiError,
  featureCatalog,
  hasFeature,
  includesFeature,
  periods,
  plans,
  planTotal,
  subscriptionAction,
  type Payment,
  type Period,
  type Plan,
  type Salon,
  type SubscriptionAction,
  type SubscriptionQuote,
} from '@/lib/api'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Select } from '@/components/Controls'
import {
  date,
  dateTime,
  Dialog,
  domainLabel,
  fa,
  handleFailure,
  isActive,
  Loading,
  Notice,
  PageTitle,
  planName,
  useDashboard,
} from '../shared'
import { useCollection } from '../useCollection'
import s from '../dashboard.module.css'
import b from './Subscription.module.css'

const money = (value: number) => fa(value) + ' تومان'
const live = featureCatalog.filter((f) => f.available)
const labels = {
  purchase: 'خرید اشتراک',
  renew: 'تمدید اشتراک',
  upgrade: 'ارتقای فوری',
  downgrade: 'تغییر پلن برای دورهٔ بعد',
  grant: 'ثبت توسط میرای',
}
const confirmations: Record<SubscriptionAction, string> = {
  purchase: 'تأیید و فعال‌سازی',
  renew: 'تأیید تمدید',
  upgrade: 'تأیید ارتقا',
  downgrade: 'تأیید دورهٔ بعد',
}
const expired = 'مهلت تأیید این مبلغ تمام شد.'
const explanations: Record<SubscriptionAction, string> = {
  purchase: 'اشتراک پس از تأیید شما شروع می‌شود و تمدید خودکار ندارد.',
  renew: 'مدت انتخابی به انتهای اشتراک فعلی اضافه می‌شود.',
  upgrade:
    'پلن جدید بلافاصله فعال می‌شود. فقط اختلاف قیمت دو پلن برای زمان باقی‌مانده محاسبه شده و تاریخ پایان تغییری نمی‌کند.',
  downgrade:
    'پلن فعلی تا پایان دوره حفظ می‌شود. با لغو تغییر پیش از شروع دورهٔ بعد، مبلغ کامل به اعتبار اشتراک همین سالن برمی‌گردد.',
}

function LostAccess({ salon, target }: { salon: Salon; target: Plan }) {
  const removed = live.filter(
    (f) => salon.plan && includesFeature(salon.plan, f.id) && !includesFeature(target, f.id),
  )
  if (!removed.length) return null
  return (
    <Notice>
      در پلن {planName(target)}، {removed.map((f) => '«' + f.title + '»').join(' و ')} غیرفعال می‌شود.
      {salon.domain && !includesFeature(target, 'domain') && (
        <>
          {' '}
          دامنه حذف نمی‌شود. از <bdi dir="ltr">{salon.slug}.getmiray.ir</bdi> وارد شوید.
        </>
      )}
    </Notice>
  )
}

function Checkout({
  salon,
  plan,
  period,
  changePeriod,
  close,
  success,
}: {
  salon: Salon
  plan: Plan
  period: Period
  changePeriod: (value: Period) => void
  close: () => void
  success: (salon: Salon) => void
}) {
  const { refresh } = useDashboard()
  const action = subscriptionAction(salon, plan)
  const months = action === 'upgrade' ? 0 : period
  const [quote, setQuote] = useState<SubscriptionQuote>()
  const [attempt, setAttempt] = useState(0)
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const path = '/salons/' + salon.id

  useEffect(() => {
    const controller = new AbortController()
    let timer: number
    setQuote(undefined)
    setIssue('')
    api<SubscriptionQuote>(path + '/subscription/quote', 'POST', { plan, months }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        if (result.action !== action || result.plan !== plan || result.months !== months) {
          setIssue('وضعیت اشتراک تغییر کرده است.')
          return
        }
        setQuote(result)
        timer = window.setTimeout(
          () => setIssue(expired),
          Math.max(0, Date.parse(result.validUntil) - Date.now()),
        )
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        handleFailure(err)
        setIssue('دریافت مبلغ انجام نشد.')
      })
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [path, plan, months, action, attempt])

  async function retry() {
    setBusy(true)
    try {
      await refresh()
      setAttempt((n) => n + 1)
    } catch (err) {
      handleFailure(err)
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || submitting.current || issue || !quote?.available || quote.months !== months) return
    if (Date.parse(quote.validUntil) <= Date.now()) {
      setIssue(expired)
      return
    }
    submitting.current = true
    setBusy(true)
    try {
      // A retry after an interrupted response must reuse the confirmed quote.
      const next = await api<Salon>(path + '/subscribe', 'POST', {
        plan,
        months,
        requestId: quote.id,
        quoteId: quote.id,
      })
      success(next)
    } catch (err) {
      handleFailure(err)
      if (err instanceof ApiError && err.status >= 400 && err.status < 500)
        setIssue('مبلغ و شرایط اشتراک را دوباره بررسی کنید.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog title={labels[action]} close={close} busy={busy}>
      <form className={s.stack + ' ' + b.checkout} onSubmit={submit}>
        <div>
          <h3 className={b.name}>
            {salon.name} · پلن {planName(plan)}
          </h3>
          <p>{explanations[action]}</p>
        </div>
        {action !== 'upgrade' && (
          <div className={s.field}>
            مدت اشتراک
            <Select
              label="مدت اشتراک"
              value={String(period)}
              options={periods.map((n) => ({ value: String(n), label: fa(n) + ' ماه' }))}
              onChange={(value) => changePeriod(periods.find((n) => String(n) === value) ?? 1)}
              disabled={busy}
            />
          </div>
        )}
        {action === 'downgrade' && <LostAccess salon={salon} target={plan} />}
        {action === 'purchase' && salon.domain && !includesFeature(plan, 'domain') && (
          <Notice>در این پلن دامنهٔ اختصاصی غیرفعال می‌ماند. آدرس رایگان میرای در دسترس است.</Notice>
        )}
        {issue ? (
          <div className={b.retry}>
            <p>{issue}</p>
            <button type="button" className={s.textAction} disabled={busy} onClick={retry}>
              <RefreshCw size={16} /> محاسبهٔ دوباره
            </button>
          </div>
        ) : !quote || quote.months !== months ? (
          <Loading />
        ) : (
          <div className={b.invoice} aria-live="polite">
            <div className={s.review}>
              <div>
                <span>شروع</span>
                <strong>
                  {action === 'purchase' || action === 'upgrade' ? 'پس از تأیید' : dateTime(quote.startsAt)}
                </strong>
              </div>
              <div>
                <span>{action === 'purchase' ? 'پایان تقریبی' : 'پایان'}</span>
                <strong>{action === 'purchase' ? date(quote.expiresAt) : dateTime(quote.expiresAt)}</strong>
              </div>
              <div>
                <span>{action === 'upgrade' ? 'اختلاف قیمت' : 'ارزش دوره'}</span>
                <strong>{money(quote.amount)}</strong>
              </div>
              {quote.creditUsed > 0 && (
                <div>
                  <span>از اعتبار اشتراک</span>
                  <strong>{money(quote.creditUsed)}</strong>
                </div>
              )}
              <div className={b.total}>
                <b>مبلغ نهایی</b>
                <strong>{money(quote.due)}</strong>
              </div>
            </div>
            <p className={s.subtle}>
              {quote.available
                ? 'مبلغ تا ' + dateTime(quote.validUntil) + ' معتبر است. ثبت بدون برداشت بانکی انجام می‌شود.'
                : 'درگاه پرداخت هنوز فعال نیست. برای ثبت اشتراک با تیم میرای تماس بگیرید.'}
            </p>
          </div>
        )}
        <div className={s.actions}>
          {!issue && quote?.available === false ? (
            <Link className={s.primary + ' ' + s.grow} href="/contact">
              تماس با تیم میرای
            </Link>
          ) : !issue ? (
            <button
              type="submit"
              className={s.primary + ' ' + s.grow}
              disabled={busy || !quote?.available || quote.months !== months}
            >
              {busy ? 'در حال ثبت…' : confirmations[action]}
            </button>
          ) : null}
          <button type="button" className={s.secondary} onClick={close} disabled={busy}>
            انصراف
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function History({ salon }: { salon: Salon }) {
  const path = '/salons/' + salon.id + '/payments'
  const { items, error, reload } = useCollection<Payment>(path)
  const [downloading, setDownloading] = useState(false)

  async function download() {
    setDownloading(true)
    try {
      const { csv } = await api<{ csv: string }>(path + '/export')
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'miray-subscriptions.csv'
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      handleFailure(err)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <section className={s.panel}>
      <div className={b.toolbar}>
        <div className={s.row}>
          <span className={s.icon}>
            <ReceiptText size={20} />
          </span>
          <h2>سوابق اشتراک</h2>
        </div>
        {hasFeature(salon, 'billingExport') && (
          <button className={s.textAction} disabled={downloading} onClick={download}>
            <Download size={16} /> دریافت فایل CSV
          </button>
        )}
      </div>
      {error && (
        <button className={s.textAction} onClick={reload}>
          <RefreshCw size={15} /> دریافت دوبارهٔ سوابق
        </button>
      )}
      {!items && !error && <Loading />}
      {items?.length === 0 && <p className={b.empty}>هنوز اشتراکی برای این سالن ثبت نشده است.</p>}
      {items?.map((item) => (
        <details key={item.id} className={b.record}>
          <summary>
            <div>
              <strong>
                {item.action ? labels[item.action] : 'اشتراک'} · {planName(item.plan)}
                {item.months > 0 && ' · ' + fa(item.months) + ' ماه'}
              </strong>
              <time className={s.subtle} dateTime={item.createdAt}>
                {date(item.createdAt)}
              </time>
            </div>
            <div>
              <strong>{item.source === 'admin' ? 'بدون هزینه' : money(item.amount)}</strong>
              <span className={s.subtle}>
                {item.cancelledAt
                  ? 'لغو شده'
                  : item.id === salon.scheduled?.paymentId
                    ? 'دورهٔ بعد'
                    : 'ثبت شده'}
              </span>
            </div>
            <ChevronDown size={17} />
          </summary>
          <dl className={s.details + ' ' + b.receipt}>
            <div>
              <dt>زمان ثبت</dt>
              <dd>{dateTime(item.createdAt)}</dd>
            </div>
            {item.previousPlan && item.previousPlan !== item.plan && (
              <div>
                <dt>پلن قبلی</dt>
                <dd>{planName(item.previousPlan)}</dd>
              </div>
            )}
            {item.startsAt && (
              <div>
                <dt>شروع دوره</dt>
                <dd>{dateTime(item.startsAt)}</dd>
              </div>
            )}
            {item.expiresAt && (
              <div>
                <dt>پایان دوره</dt>
                <dd>{dateTime(item.expiresAt)}</dd>
              </div>
            )}
            {item.creditUsed > 0 && (
              <div>
                <dt>از اعتبار اشتراک</dt>
                <dd>{money(item.creditUsed)}</dd>
              </div>
            )}
            {item.cancelledAt && (
              <div>
                <dt>بازگشت به اعتبار</dt>
                <dd>
                  {money(item.amount)} · {dateTime(item.cancelledAt)}
                </dd>
              </div>
            )}
            <div>
              <dt>ثبت اشتراک</dt>
              <dd>{item.source === 'admin' ? 'توسط میرای' : 'بدون برداشت بانکی'}</dd>
            </div>
          </dl>
        </details>
      ))}
    </section>
  )
}

function CurrentPlan({ salon, cancel }: { salon: Salon; cancel: () => void }) {
  const { scheduled } = salon
  const active = isActive(salon)
  return (
    <section className={s.panel + ' ' + b.summary}>
      <div className={b.toolbar}>
        <div className={s.row}>
          <span className={s.icon + ' ' + s.rose}>
            <Crown size={21} />
          </span>
          <div>
            <div className={s.row}>
              <h2>{salon.plan ? 'پلن ' + planName(salon.plan) : 'بدون اشتراک'}</h2>
              <span className={s.badge + (active ? ' ' + s.active : '')}>
                {salon.suspended ? 'محدود' : active ? 'فعال' : 'پایان‌یافته'}
              </span>
            </div>
            {salon.expiresAt && (
              <p>
                {Date.parse(salon.expiresAt) > Date.now() ? 'اعتبار تا ' : 'پایان اعتبار در '}
                {dateTime(salon.expiresAt)}
              </p>
            )}
          </div>
        </div>
        {hasFeature(salon, 'domain') && (
          <Link href="/dashboard/domain" className={s.textAction + ' ' + b.domain}>
            {salon.domain ? 'دامنهٔ اختصاصی · ' + domainLabel(salon) : 'اتصال دامنهٔ اختصاصی'}
            <ChevronLeft size={16} />
          </Link>
        )}
        {salon.credit > 0 && (
          <div className={b.credit}>
            <Wallet size={18} /> اعتبار اشتراک <b>{money(salon.credit)}</b>
          </div>
        )}
      </div>
      {scheduled && (
        <div className={b.next}>
          <div className={b.toolbar}>
            <div className={s.row}>
              <span className={s.icon + ' ' + s.violet}>
                <CalendarClock size={20} />
              </span>
              <div>
                <h3>دورهٔ بعد · پلن {planName(scheduled.plan)}</h3>
                <p>
                  از {dateTime(scheduled.startsAt)} تا {dateTime(scheduled.expiresAt)}
                </p>
              </div>
            </div>
            <button className={s.secondary} onClick={cancel}>
              لغو تغییر پلن
            </button>
          </div>
          <LostAccess salon={salon} target={scheduled.plan} />
          <p className={s.subtle}>برای تمدید یا انتخاب پلنی دیگر، ابتدا تغییر دورهٔ بعد را لغو کنید.</p>
        </div>
      )}
    </section>
  )
}

function actionLabel(action: SubscriptionAction, name: string) {
  if (action === 'purchase') return 'انتخاب ' + name
  if (action === 'upgrade') return 'ارتقا به ' + name
  if (action === 'downgrade') return 'انتخاب ' + name + ' برای دورهٔ بعد'
  return 'تمدید اشتراک'
}

export default function Subscription() {
  const { salon, saveSalon, refresh } = useDashboard()
  const query = useSearchParams()
  const [period, setPeriod] = useState<Period>(
    () => periods.find((n) => String(n) === query.get('months')) ?? 1,
  )
  const [checkout, setCheckout] = useState<Plan>()
  const [cancelId, setCancelId] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  if (!salon) return null
  const selected = !message && plans.find((p) => p.id === query.get('plan'))?.id
  const highlighted = selected || salon.plan
  const scheduled = salon.scheduled

  function complete(next: Salon) {
    saveSalon(next)
    setCheckout(undefined)
    setCancelId(undefined)
    setMessage(
      next.scheduled
        ? 'پلن ' +
            planName(next.scheduled.plan) +
            ' از ' +
            dateTime(next.scheduled.startsAt) +
            ' فعال می‌شود.'
        : scheduled
          ? 'تغییر پلن لغو شد و ' + money(scheduled.amount) + ' به اعتبار اشتراک برگشت.'
          : 'پلن ' + planName(next.plan) + ' تا ' + dateTime(next.expiresAt!) + ' فعال شد.',
    )
    window.scrollTo(0, 0)
  }

  async function cancel() {
    if (!salon || !cancelId || busy || cancelId !== scheduled?.paymentId) return
    setBusy(true)
    try {
      complete(
        await api<Salon>('/salons/' + salon.id + '/subscription/cancel', 'POST', { paymentId: cancelId }),
      )
    } catch (err) {
      handleFailure(err)
      if (err instanceof ApiError && err.status === 409) {
        setCancelId(undefined)
        await refresh().catch(handleFailure)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageTitle title="اشتراک و تمدید" description={salon.name}>
        <Link
          className={s.textAction}
          href={'/pricing?months=' + period + '#compare'}
          target="_blank"
          rel="noopener"
        >
          مقایسهٔ امکانات <ArrowUpLeft size={17} />
        </Link>
      </PageTitle>
      <div className={s.stack}>
        {message && <Notice kind="success">{message}</Notice>}
        {salon.plan && <CurrentPlan salon={salon} cancel={() => setCancelId(scheduled?.paymentId)} />}
        {!salon.suspended && !scheduled && (
          <section className={b.options}>
            <div className={b.toolbar}>
              <h2>مدت اشتراک</h2>
              <div className={b.periods} role="group" aria-label="مدت اشتراک">
                {periods.map((n) => (
                  <button key={n} type="button" onClick={() => setPeriod(n)} aria-pressed={period === n}>
                    {fa(n)} ماه
                  </button>
                ))}
              </div>
            </div>
            <div className={s.plans}>
              {plans.map((plan) => {
                const action = subscriptionAction(salon, plan.id)
                const focus = plan.id === highlighted
                return (
                  <article key={plan.id} className={s.panel + ' ' + s.plan + (focus ? ' ' + s.chosen : '')}>
                    <div className={b.toolbar}>
                      <h2>{plan.name}</h2>
                      {action === 'renew' ? (
                        <span className={s.badge + ' ' + s.active}>پلن فعلی</span>
                      ) : selected === plan.id ? (
                        <span className={s.badge}>انتخاب شما</span>
                      ) : null}
                    </div>
                    <p>
                      <strong>{fa(plan.price)}</strong> تومان در ماه
                    </p>
                    <div className={b.duration}>
                      {action === 'upgrade'
                        ? 'فقط اختلاف قیمت تا پایان دوره'
                        : 'مجموع ' + fa(period) + ' ماه · ' + money(planTotal(plan.id, period))}
                    </div>
                    <ul>
                      <li>
                        <Check size={16} aria-hidden />
                        {fa(plan.smsPerMonth)} پیامک رایگان در ماه
                      </li>
                      {live.map((feature) => {
                        const included = includesFeature(plan.id, feature.id)
                        return (
                          <li key={feature.id} className={included ? undefined : b.unavailable}>
                            {included ? (
                              <Check size={16} aria-label="دارد" />
                            ) : (
                              <Minus size={16} aria-label="ندارد" />
                            )}
                            {feature.title}
                          </li>
                        )
                      })}
                    </ul>
                    <div className={b.limits}>
                      ظرفیت پس از عرضهٔ ابزارهای سالن
                      <div>
                        {plan.providers ? fa(plan.providers) + ' خدمت‌دهنده' : 'خدمت‌دهندهٔ نامحدود'}
                        {' · '}
                        {plan.branches ? fa(plan.branches) + ' شعبه' : 'شعبهٔ نامحدود'}
                      </div>
                    </div>
                    <button
                      className={focus || (!highlighted && plan.id === 'pro') ? s.primary : s.secondary}
                      onClick={() => setCheckout(plan.id)}
                    >
                      {actionLabel(action, plan.name)}
                    </button>
                  </article>
                )
              })}
            </div>
            <p className={s.subtle}>
              تمدید خودکار نیست.{' '}
              {isActive(salon) &&
                'ارتقا از همین امروز و تغییر به پلن ارزان‌تر از پایان دورهٔ فعلی انجام می‌شود.'}
            </p>
          </section>
        )}
        <Link className={s.listButton} href="/dashboard/sms">
          <span className={s.icon + ' ' + s.rose}>
            <MessageSquareText size={20} />
          </span>
          <span className={s.grow}>
            <b>موجودی و شارژ پیامک</b>
            <span className={s.subtle}>پرداخت‌های پیامک جدا از اشتراک ثبت می‌شوند.</span>
          </span>
          <ChevronLeft size={17} />
        </Link>
        <History
          key={[salon.id, salon.plan, salon.expiresAt, salon.credit, scheduled?.paymentId].join(':')}
          salon={salon}
        />
      </div>
      {checkout && !salon.suspended && !scheduled && (
        <Checkout
          key={[salon.id, salon.plan, salon.expiresAt, salon.credit].join(':')}
          salon={salon}
          plan={checkout}
          period={period}
          changePeriod={setPeriod}
          close={() => setCheckout(undefined)}
          success={complete}
        />
      )}
      {scheduled && cancelId === scheduled.paymentId && (
        <ConfirmDialog
          title="تغییر پلن لغو شود؟"
          description={
            <>
              پلن {planName(scheduled.plan)} برای دورهٔ بعد لغو می‌شود. پلن {planName(salon.plan)} تا{' '}
              {dateTime(scheduled.startsAt)} باقی می‌ماند.
            </>
          }
          preview={
            <span>
              {money(scheduled.amount)} به اعتبار اشتراک «{salon.name}» برمی‌گردد و از خرید بعدی اشتراک کم
              می‌شود. این اعتبار قابل انتقال یا برداشت نقدی نیست.
            </span>
          }
          confirmLabel="لغو تغییر پلن"
          danger
          busy={busy}
          onCancel={() => setCancelId(undefined)}
          onConfirm={cancel}
        />
      )}
    </>
  )
}

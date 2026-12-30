'use client'

import Link from 'next/link'
import { Accordion, AccordionPanel } from '@/components/Accordion'
import { useSearchParams } from 'next/navigation'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  ArrowUpLeft,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronLeft,
  Crown,
  FileSpreadsheet,
  Info,
  MessageSquareText,
  Minus,
  ReceiptText,
  RefreshCw,
  Wallet,
} from 'lucide-react'
import {
  api,
  ApiError,
  downloadExcel,
  featureCatalog,
  hasFeature,
  includesFeature,
  minimumGatewayToman,
  periods,
  plans,
  planTotal,
  subscriptionAction,
  type Payment,
  type Period,
  type Plan,
  type Salon,
  type SubscriptionAction,
  persianDigits,
  type SubscriptionCheckout,
  type SubscriptionPaid,
  type SubscriptionReceipt,
  type SubscriptionQuote,
} from '@/lib/api'
import { planChoice } from '@/lib/salon-routes'
import { PeriodPicker } from './PeriodPicker'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { PaymentMethods, usePaymentMethod } from '@/components/PaymentMethods'
import { useWalletBalance } from '../wallet/Balance'
import {
  date,
  dateTime,
  Dialog,
  domainLabel,
  fa,
  handleFailure,
  isActive,
  Notice,
  PageTitle,
  planName,
  useDashboard,
} from '../shared'
import { useCollection } from '../useCollection'
import s from '../dashboard.module.css'
import b from './Subscription.module.css'
import { PaymentSuccess } from './PaymentSuccess'
import { PaymentReturn } from './PaymentReturn'

const money = (value: number) => fa(value) + ' تومان'
const live = featureCatalog.filter((f) => f.available)
const planImages: Record<Plan, string> = { base: 'manager', pro: 'staff', infinite: 'studio-menu' }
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
  purchase: 'اشتراک پس از تسویه فعال می‌شود. تمدید دستی است.',
  renew: 'مدت انتخابی به انتهای اشتراک فعلی اضافه می‌شود.',
  upgrade:
    'پلن جدید پس از تسویه فعال می‌شود. فقط اختلاف قیمت دو پلن برای زمان باقی‌مانده محاسبه شده و تاریخ پایان تغییری نمی‌کند.',
  downgrade:
    'پلن فعلی تا پایان دوره حفظ می‌شود. با لغو تغییر پیش از شروع دورهٔ بعد، مبلغ کامل به اعتبار اشتراک همین سالن برمی‌گردد.',
}

function quoteNote(quote: SubscriptionQuote, wallet: boolean) {
  const until = 'مبلغ تا ' + dateTime(quote.validUntil) + ' معتبر است. '
  if (!quote.due) return until + 'نیازی به پرداخت بانکی نیست.'
  if (wallet && quote.due < minimumGatewayToman)
    return until + 'برای مبالغ کمتر از ' + money(minimumGatewayToman) + ' فقط پرداخت از کیف پول فعال است.'
  if (wallet) return until + 'با تأیید شما مبلغ نهایی از موجودی کیف پول سالن کم می‌شود.'
  if (quote.due === minimumGatewayToman && quote.walletDue < quote.due)
    return (
      until +
      'حداقل مبلغ پرداخت آنلاین ' +
      money(minimumGatewayToman) +
      ' است. اعتبار باقی‌مانده برای خرید بعدی حفظ می‌شود.'
    )
  return until + 'پس از پرداخت آنلاین به همین صفحه برمی‌گردید.'
}

function LostAccess({ salon, target }: { salon: Salon; target: Plan }) {
  const tier = plans.find((p) => p.id === target)
  const removed = live.filter(
    (f) => salon.plan && includesFeature(salon.plan, f.id) && !includesFeature(target, f.id),
  )
  return (
    <Notice>
      {removed.length > 0 && (
        <>
          در پلن {planName(target)}، {removed.map((f) => '«' + f.title + '»').join(' و ')} غیرفعال
          می‌شود.{' '}
        </>
      )}
      {tier?.branches != null && (
        <>
          ظرفیت پلن جدید {fa(tier.branches)} شعبه و {fa(tier.providers)} خدمت‌دهنده است. شعبهٔ اصلی در اولویت
          است. اطلاعات شعبه‌ها و خدمت‌دهنده‌های مازاد حفظ می‌شود. شعبه‌های غیرفعال هم در سقف ثبت شعبه حساب
          می‌شوند.
        </>
      )}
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
  success: (payment: SubscriptionPaid) => void
}) {
  const { refresh } = useDashboard()
  const action = subscriptionAction(salon, plan)
  const months = action === 'upgrade' ? 0 : period
  const [result, setQuote] = useState<SubscriptionQuote>()
  // Hide the old amount immediately, even before the effect for the new period runs.
  const quote =
    result?.months === months && result.plan === plan && result.action === action ? result : undefined
  const [attempt, setAttempt] = useState(0)
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const path = '/salons/' + salon.id
  const funds = useWalletBalance()
  const payment = usePaymentMethod(quote?.due ? funds : undefined, quote?.walletDue ?? 0, !!quote?.available)
  const wallet = payment.method === 'wallet'
  const due = quote ? (wallet ? quote.walletDue : quote.due) : 0
  const creditUsed = quote ? quote.amount - due : 0
  const ready = quote && (!due || payment.ready)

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

  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return
      submitting.current = false
      setBusy(false)
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  async function retry() {
    setBusy(true)
    setQuote(undefined)
    setIssue('')
    try {
      await refresh()
      setAttempt((n) => n + 1)
    } catch (err) {
      handleFailure(err)
      setIssue('دریافت مبلغ انجام نشد.')
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || submitting.current || issue || !quote || !ready) return
    if (Date.parse(quote.validUntil) <= Date.now()) {
      setIssue(expired)
      return
    }
    submitting.current = true
    setBusy(true)
    try {
      // A retry after an interrupted response must reuse the confirmed quote.
      const next = await api<SubscriptionCheckout>(path + '/subscribe', 'POST', {
        plan,
        months,
        requestId: quote.id,
        quoteId: quote.id,
        method: payment.method,
      })
      if (next.status === 'redirect') {
        window.location.assign(next.url)
        return
      }
      success(next)
    } catch (err) {
      if (wallet) void funds.reload()
      handleFailure(err)
      if (err instanceof ApiError && err.status >= 400 && err.status < 500)
        setIssue('مبلغ و شرایط اشتراک را دوباره بررسی کنید.')
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog title={labels[action]} close={close} busy={busy} className={b.checkoutDialog}>
      <form className={b.checkout} data-action={action} onSubmit={submit}>
        <div className={b.checkoutBody} data-scroll-area>
          <div className={b.checkoutHeading}>
            <div className={s.row}>
              <img src={'/photos/' + planImages[plan] + '.webp'} width={46} height={46} alt="" />
              <div>
                <h3>پلن {planName(plan)}</h3>
                <span className={s.subtle}>{salon.name}</span>
              </div>
            </div>
            <p>{explanations[action]}</p>
          </div>
          {action !== 'upgrade' && (
            <div className={s.field + ' ' + b.duration}>
              مدت اشتراک
              <PeriodPicker value={period} onChange={changePeriod} disabled={busy} />
            </div>
          )}
          {action === 'downgrade' && <LostAccess salon={salon} target={plan} />}
          {action === 'purchase' && salon.domain && !includesFeature(plan, 'domain') && (
            <Notice>در این پلن دامنهٔ اختصاصی غیرفعال می‌ماند. آدرس رایگان میرای در دسترس است.</Notice>
          )}
          {issue ? (
            <div className={b.retry} role="alert">
              <p>{issue}</p>
              <button type="button" className={s.textAction} disabled={busy} onClick={retry}>
                <RefreshCw size={16} /> محاسبهٔ دوباره
              </button>
            </div>
          ) : (
            <div className={b.invoice} aria-live="polite" aria-busy={!quote}>
              <div className={s.review}>
                <div>
                  <span>شروع</span>
                  <strong>
                    {action === 'purchase' || action === 'upgrade' ? (
                      'پس از تأیید'
                    ) : quote ? (
                      dateTime(quote.startsAt)
                    ) : (
                      <Skeleton width={118} />
                    )}
                  </strong>
                </div>
                <div>
                  <span>{action === 'purchase' ? 'پایان تقریبی' : 'پایان'}</span>
                  <strong>
                    {!quote ? (
                      <Skeleton width={action === 'purchase' ? 86 : 118} />
                    ) : action === 'purchase' ? (
                      date(quote.expiresAt)
                    ) : (
                      dateTime(quote.expiresAt)
                    )}
                  </strong>
                </div>
                <div>
                  <span>{action === 'upgrade' ? 'اختلاف قیمت' : 'ارزش دوره'}</span>
                  <strong>{quote ? money(quote.amount) : <Skeleton width={100} />}</strong>
                </div>
                {(quote ? creditUsed > 0 : salon.credit > 0) && (
                  <div>
                    <span>از اعتبار اشتراک</span>
                    <strong>{quote ? money(creditUsed) : <Skeleton width={94} />}</strong>
                  </div>
                )}
                <div className={b.total}>
                  <b>مبلغ نهایی</b>
                  <strong>{quote ? money(due) : <Skeleton width={112} />}</strong>
                </div>
              </div>
              {(!quote || due > 0) && <PaymentMethods payment={payment} busy={busy} pending={!quote} />}
              {quote ? (
                <p className={s.subtle}>{quoteNote(quote, wallet)}</p>
              ) : (
                <SkeletonGroup className={b.noteLoading} label="در حال محاسبهٔ مبلغ اشتراک">
                  <Skeleton width="94%" height={11} />
                  <Skeleton width="62%" height={11} />
                </SkeletonGroup>
              )}
            </div>
          )}
        </div>
        <div className={s.actions + ' ' + b.checkoutActions}>
          <button type="button" className={s.secondary} onClick={close} disabled={busy}>
            انصراف
          </button>
          {!issue && (
            <button
              type="submit"
              className={s.primary + ' ' + s.grow}
              disabled={busy || !ready}
              aria-busy={!quote || busy}
              aria-label={!quote ? 'در حال محاسبهٔ مبلغ' : undefined}
            >
              {!quote ? (
                <Skeleton width={116} height={14} />
              ) : busy ? (
                'در حال ثبت…'
              ) : !due ? (
                confirmations[action]
              ) : wallet ? (
                'پرداخت از کیف پول'
              ) : (
                'پرداخت آنلاین'
              )}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  )
}

function PaymentStatus({ payment, scheduled }: { payment: Payment; scheduled: boolean }) {
  if (payment.cancelledAt) return <span className={b.status + ' ' + b.cancelled}>لغو شده</span>
  if (scheduled) return <span className={b.status + ' ' + b.upcoming}>دورهٔ بعد</span>
  return <span className={b.status}>ثبت شده</span>
}

function History({ salon }: { salon: Salon }) {
  const path = '/salons/' + salon.id + '/payments'
  const { items, error, reload } = useCollection<Payment>(path)
  const [downloading, setDownloading] = useState(false)

  async function download() {
    setDownloading(true)
    try {
      await downloadExcel(path + '/export')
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
          <span className={s.icon + ' ' + s.violet}>
            <ReceiptText size={20} />
          </span>
          <h2>سوابق اشتراک</h2>
        </div>
        {hasFeature(salon, 'billingExport') && (
          <button
            type="button"
            className={s.textAction}
            disabled={downloading}
            aria-busy={downloading}
            aria-label={downloading ? 'در حال دریافت اکسل' : undefined}
            onClick={download}
          >
            <FileSpreadsheet size={16} aria-hidden />
            {downloading ? <Skeleton width={74} height={13} /> : 'دریافت اکسل'}
          </button>
        )}
      </div>
      {error && (
        <button className={s.textAction} onClick={reload}>
          <RefreshCw size={15} /> دریافت دوبارهٔ سوابق
        </button>
      )}
      {!items && !error && (
        <SkeletonGroup className={b.historyLoading} label="در حال دریافت سوابق اشتراک">
          <div>
            <Skeleton width="min(130px, 95%)" />
            <Skeleton width="min(96px, 75%)" height={12} />
          </div>
          <div>
            <Skeleton width={90} />
            <Skeleton width={54} height={18} radius={12} />
          </div>
          <Skeleton width={16} height={16} />
        </SkeletonGroup>
      )}
      {items?.length === 0 && (
        <p className={b.empty}>پس از خرید، جزئیات پرداخت و تاریخ هر دوره را اینجا می‌بینید.</p>
      )}
      {items?.map((item) => (
        <Accordion
          key={item.id}
          className={b.record}
          triggerClassName={b.recordTrigger}
          revealOnOpen
          title={
            <>
              <span>
                <strong>
                  {item.action ? labels[item.action] : 'اشتراک'} · {planName(item.plan)}
                </strong>
                <span className={s.subtle}>
                  <time dateTime={item.createdAt}>{date(item.createdAt)}</time>
                  {item.months > 0 && ' · ' + fa(item.months) + ' ماه'}
                </span>
              </span>
              <span>
                <strong>{item.source === 'admin' ? 'بدون هزینه' : money(item.amount)}</strong>
                <PaymentStatus payment={item} scheduled={item.id === salon.scheduled?.paymentId} />
              </span>
              <ChevronDown size={17} aria-hidden />
            </>
          }
        >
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
            {item.source === 'wallet' ? (
              <>
                <div>
                  <dt>پرداخت از کیف پول</dt>
                  <dd>{money(item.amount - item.creditUsed)}</dd>
                </div>
                <div>
                  <dt>شناسهٔ پرداخت</dt>
                  <dd dir="ltr">{item.id}</dd>
                </div>
              </>
            ) : item.refId ? (
              <>
                <div>
                  <dt>پرداخت آنلاین</dt>
                  <dd>{money(item.amount - item.creditUsed)}</dd>
                </div>
                <div>
                  <dt>شماره پیگیری</dt>
                  <dd dir="ltr">{persianDigits(item.refId)}</dd>
                </div>
              </>
            ) : (
              <div>
                <dt>ثبت اشتراک</dt>
                <dd>
                  {item.source === 'admin'
                    ? 'توسط میرای'
                    : item.source === 'credit' && item.creditUsed
                      ? 'از اعتبار اشتراک'
                      : 'بدون برداشت بانکی'}
                </dd>
              </div>
            )}
          </dl>
        </Accordion>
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
  if (action === 'downgrade') return 'انتخاب برای دورهٔ بعد'
  return 'تمدید اشتراک'
}

function PlanCard({
  plan,
  action,
  period,
  highlighted,
  checkout,
}: {
  plan: (typeof plans)[number]
  action: SubscriptionAction
  period: Period
  highlighted: Plan | null
  checkout: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const detailsId = useId()
  const card = useRef<HTMLElement>(null)
  const focused = plan.id === highlighted
  const monthly = action === 'upgrade' || period === 1

  useEffect(() => {
    if (expanded) card.current?.scrollIntoView({ block: 'nearest' })
  }, [expanded])

  return (
    <article ref={card} className={s.panel + ' ' + b.plan} data-highlight={focused}>
      <div className={b.planHeader}>
        <img src={'/photos/' + planImages[plan.id] + '.webp'} width={44} height={44} alt="" />
        <h2>{plan.name}</h2>
        {action === 'renew' ? (
          <span className={s.badge + ' ' + s.active}>پلن فعلی</span>
        ) : focused ? (
          <span className={s.badge}>انتخاب شما</span>
        ) : null}
      </div>
      <div className={b.price}>
        <strong>{fa(monthly ? plan.price : planTotal(plan.id, period))}</strong>
        {monthly ? 'تومان در ماه' : 'تومان برای ' + fa(period) + ' ماه'}
        {action === 'upgrade' ? (
          <div>فقط اختلاف قیمت تا پایان دوره</div>
        ) : period !== 1 ? (
          <div>ماهانه {money(plan.price)}</div>
        ) : null}
      </div>
      <div className={b.allowance}>
        <MessageSquareText size={17} />
        {fa(plan.smsPerMonth)} پیامک رایگان در ماه
      </div>
      <AccordionPanel className={b.planDetails} id={detailsId} expanded={expanded} inert={false}>
        <div className={b.features}>
          <ul>
            <li>
              <Check size={16} aria-hidden />
              {plan.branches === null ? 'شعبه‌های نامحدود' : fa(plan.branches) + ' شعبه با احتساب شعبهٔ اصلی'}
            </li>
            {live.map((feature) => {
              const included = includesFeature(plan.id, feature.id)
              return (
                <li key={feature.id} className={included ? undefined : b.unavailable}>
                  {included ? <Check size={16} aria-label="دارد" /> : <Minus size={16} aria-label="ندارد" />}
                  {feature.title}
                </li>
              )
            })}
          </ul>
          <div className={b.limits}>
            ظرفیت هر سالن
            <div>{plan.providers === null ? 'خدمت‌دهندهٔ نامحدود' : fa(plan.providers) + ' خدمت‌دهنده'}</div>
          </div>
        </div>
      </AccordionPanel>
      <div className={b.planActions}>
        <button
          type="button"
          className={b.toggle}
          aria-label={'جزئیات پلن ' + plan.name}
          aria-controls={detailsId}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          جزئیات <ChevronDown size={16} aria-hidden />
        </button>
        <button
          type="button"
          className={focused || (!highlighted && plan.id === 'pro') ? s.primary : s.secondary}
          aria-label={action === 'downgrade' ? 'انتخاب برای دورهٔ بعد، پلن ' + plan.name : undefined}
          onClick={checkout}
        >
          {actionLabel(action, plan.name)}
        </button>
      </div>
    </article>
  )
}

export default function Subscription() {
  const { salon, saveSalon, refresh } = useDashboard()
  const { reload } = useWalletBalance()
  const query = useSearchParams()
  const [period, setPeriod] = useState<Period>(
    () => periods.find((n) => String(n) === query.get('months')) ?? 1,
  )
  const [checkout, setCheckout] = useState<Plan | undefined>(() => {
    if (!salon || salon.plan || salon.suspended || salon.scheduled || query.has('checkoutId')) return
    if (query.get('review') === '1') return planChoice(query)?.plan
  })
  useEffect(() => {
    if (query.get('review') !== '1' || query.has('checkoutId')) return
    const url = new URL(window.location.href)
    url.searchParams.delete('review')
    window.history.replaceState(null, '', url)
  }, [query])
  const [receipt, setReceipt] = useState<SubscriptionReceipt>()
  const [cancelId, setCancelId] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  if (!salon) return null
  const selected = !message && plans.find((p) => p.id === query.get('plan'))?.id
  const highlighted = selected || (isActive(salon) ? salon.plan : null)
  const scheduled = salon.scheduled
  const checkingPayment = !receipt && query.has('checkoutId')

  function paid(payment: SubscriptionPaid) {
    if (payment.receipt.source === 'wallet') void reload()
    saveSalon(payment.salon)
    setCheckout(undefined)
    setMessage('')
    setReceipt(payment.receipt)
    window.history.replaceState(null, '', '/dashboard/subscription')
    window.scrollTo(0, 0)
  }

  async function cancel() {
    if (!salon || !cancelId || busy || cancelId !== scheduled?.paymentId) return
    setBusy(true)
    try {
      saveSalon(
        await api<Salon>('/salons/' + salon.id + '/subscription/cancel', 'POST', { paymentId: cancelId }),
      )
      setCancelId(undefined)
      setMessage('تغییر پلن لغو شد و ' + money(scheduled.amount) + ' به اعتبار اشتراک برگشت.')
      window.scrollTo(0, 0)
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
      <PageTitle title="اشتراک و تمدید">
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
        {receipt ? (
          <PaymentSuccess receipt={receipt} salon={salon} close={() => setReceipt(undefined)} />
        ) : (
          checkingPayment && <PaymentReturn key={query.toString()} salonId={salon.id} success={paid} />
        )}
        {message && <Notice kind="success">{message}</Notice>}
        {salon.plan && <CurrentPlan salon={salon} cancel={() => setCancelId(scheduled?.paymentId)} />}
        {!checkingPayment && !salon.suspended && !scheduled && (
          <section className={b.options}>
            <div className={b.toolbar}>
              <h2>مدت اشتراک</h2>
              <PeriodPicker value={period} onChange={setPeriod} />
            </div>
            <div className={b.plans}>
              {plans.map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  period={period}
                  action={subscriptionAction(salon, plan.id)}
                  highlighted={highlighted}
                  checkout={() => setCheckout(plan.id)}
                />
              ))}
            </div>
            <p className={s.subtle + ' ' + b.note}>
              <Info size={16} />
              <span>
                اشتراک به‌صورت خودکار تمدید نمی‌شود.{' '}
                {isActive(salon) &&
                  'ارتقا از همین امروز و تغییر به پلن ارزان‌تر از پایان دورهٔ فعلی انجام می‌شود.'}
              </span>
            </p>
          </section>
        )}
        <Link className={s.listButton + ' ' + b.sms} href="/dashboard/sms">
          <span className={s.icon + ' ' + s.rose}>
            <MessageSquareText size={20} />
          </span>
          <span className={s.grow}>
            <b>موجودی و شارژ پیامک</b>
            <span className={s.subtle}>پرداخت‌های پیامک جدا از اشتراک ثبت می‌شوند.</span>
          </span>
          <ChevronLeft size={17} />
        </Link>
        <History key={[salon.id, salon.billingRevision, scheduled?.paymentId].join(':')} salon={salon} />
      </div>
      {checkout && !salon.suspended && !scheduled && (
        <Checkout
          key={[salon.id, salon.plan, salon.expiresAt, salon.credit].join(':')}
          salon={salon}
          plan={checkout}
          period={period}
          changePeriod={setPeriod}
          close={() => setCheckout(undefined)}
          success={paid}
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

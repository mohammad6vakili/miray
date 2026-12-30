import Link from 'next/link'
import { Textarea } from '@/components/Inputs'
import { useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, Phone, CircleCheck, Crown, Globe, Pause, Play, Undo2 } from 'lucide-react'
import {
  branchCapacity,
  featureCatalog,
  formatBranchAddress,
  hasFeature,
  includesFeature,
  periods,
  persianDigits,
  plans,
  type AdminData,
  type Plan,
} from '@/lib/api'
import { ConfirmDialog, type Confirmation } from '@/components/ConfirmDialog'
import { FieldError, Select, validation } from '@/components/Controls'
import {
  domains,
  mobile,
  paymentSource,
  paymentTerm,
  paymentType,
  planName,
  salonStatus,
  status,
  userRole,
  type Detail,
} from './Records'
import { Alert, date, dateTime, Details, Dialog, number } from './ui'
import styles from './admin.module.css'

type PendingChange = Omit<Confirmation, 'onConfirm'> & {
  changes: object
  success: string
}

type Props = {
  busy: boolean
  data: AdminData
  detail: Detail
  open: (detail: Detail) => void
  back?: () => void
  onClose: () => void
  update: (path: string, changes: object, message: string) => Promise<void>
}

export function Actions({ busy, data, detail: { type, id }, open, back, onClose, update }: Props) {
  const salon = data.salons.find((s) => s.id === id)
  const [plan, setPlan] = useState<Plan>(salon?.plan ?? 'base')
  const [months, setMonths] = useState(1)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [step, setStep] = useState<'reject' | 'guide' | null>(null)
  const [pending, ask] = useState<PendingChange>()
  const grant = useRef<{ plan: Plan; months: number; requestId: string } | null>(null)

  const field = useRef<HTMLTextAreaElement>(null)
  if (pending) {
    const { changes, success, ...prompt } = pending
    const resource = type === 'consultations' ? 'demos' : type === 'tickets' ? 'tickets' : 'salons'
    return (
      <ConfirmDialog
        {...prompt}
        busy={busy}
        onCancel={() => ask(undefined)}
        onConfirm={() => update(resource + '/' + id, changes, success)}
      />
    )
  }

  function validNote(label: string) {
    const problem = validation.required(text, label)
    setError(problem)
    if (problem) field.current?.focus()
    return !problem
  }
  function note(label: string, limit: number, rows = 4) {
    return (
      <label>
        {label}
        <Textarea
          ref={field}
          rows={rows}
          required
          aria-invalid={!!error}
          aria-describedby={error ? 'note-error' : undefined}
          value={text}
          maxLength={limit}
          disabled={busy}
          onChange={(e) => {
            setText(e.target.value)
            if (error) setError(validation.required(e.target.value, label))
          }}
        />
        <FieldError message={error} id="note-error" />
      </label>
    )
  }

  function noteActions(label: string, callback: () => void, destructive = false) {
    return (
      <div className={styles.buttons}>
        <button
          type="button"
          className={destructive ? styles.danger : styles.primary}
          onClick={callback}
          disabled={busy}
        >
          {label}
        </button>
      </div>
    )
  }

  function show(title: string, contents: ReactNode) {
    return (
      <Dialog
        title={title}
        onClose={onClose}
        busy={busy}
        back={
          step
            ? {
                label: 'بازگشت به بررسی دامنه',
                onClick: () => {
                  setStep(null)
                  setError('')
                },
              }
            : back
              ? { label: 'بازگشت به جزئیات قبلی', onClick: back }
              : undefined
        }
      >
        {contents}
      </Dialog>
    )
  }

  function showSalon(salonId: string) {
    const s = data.salons.find((item) => item.id === salonId)
    return (
      s && (
        <button
          key={s.id}
          disabled={busy}
          className={styles.link}
          onClick={() => open({ type: 'salons', id: s.id })}
        >
          {s.name}
          <ChevronLeft size={15} />
        </button>
      )
    )
  }

  if (type === 'salons' && salon) {
    const { suspended, scheduled } = salon
    const canGrant = !suspended && !scheduled
    const rights = featureCatalog.filter((f) => hasFeature(salon, f.id))
    const currentLimit = branchCapacity(salon)
    const toggle = suspended ? 'رفع تعلیق' : 'تعلیق سالن'
    const grantPlan = () => {
      if (!canGrant) return
      const lost = rights.filter((f) => !includesFeature(plan, f.id))
      const limit = plans.find((item) => item.id === plan)!.branches
      if (!grant.current || grant.current.plan !== plan || grant.current.months !== months) {
        grant.current = { plan, months, requestId: crypto.randomUUID() }
      }
      ask({
        title: 'ثبت اشتراک',
        icon: Crown,
        description: (
          <>
            اشتراک <b>{planName(plan)}</b> به مدت <b>{number(months)} ماه</b> برای «{salon.name}» بدون دریافت
            وجه ثبت می‌شود.{' '}
            {status(salon) === 'فعال' &&
              (salon.plan === plan
                ? 'مدت جدید به اعتبار فعلی اضافه می‌شود.'
                : 'پلن همین حالا تغییر می‌کند و اعتبار باقی‌مانده با نرخ پلن جدید محاسبه می‌شود.')}
            {limit !== null && (currentLimit === null || currentLimit > limit) && (
              <>
                {' '}
                سقف ثبت شعبه به {number(limit)} می‌رسد. شعبهٔ اصلی در اولویت است و اطلاعات شعبه‌های خارج از
                ظرفیت حفظ می‌شود.
              </>
            )}
            {!!lost.length && ' دسترسی به ' + lost.map((f) => f.title).join(' و ') + ' قطع می‌شود.'}
          </>
        ),
        confirmLabel: 'ثبت اشتراک',
        changes: { ...grant.current, billingRevision: salon.billingRevision },
        success: 'اشتراک سالن به‌روزرسانی شد.',
      })
    }
    return show(
      salon.name,
      <>
        <Details
          rows={[
            ['مالک', salon.owner.name],
            ['موبایل مالک', mobile(salon.owner.phone)],
            ['تلفن سالن', salon.phone && mobile(salon.phone)],
            ['نشانی', formatBranchAddress(salon)],
            [
              'آدرس میرای',
              <bdi dir="ltr" key="host">
                {salon.slug}.getmiray.ir
              </bdi>,
            ],
            [
              'دامنهٔ اختصاصی',
              salon.domain && (
                <button className={styles.link} disabled={busy} onClick={() => open({ type: 'domains', id })}>
                  <bdi dir="ltr">{salon.domain}</bdi>
                  <ChevronLeft size={15} />
                </button>
              ),
            ],
            ['وضعیت', salonStatus(salon)],
            ['پلن', planName(salon.plan)],
            [
              'سقف ثبت شعبه',
              currentLimit === null ? 'نامحدود' : number(currentLimit) + ' با احتساب شعبهٔ اصلی',
            ],
            ['پایان دوره', salon.expiresAt && dateTime(salon.expiresAt)],
            ['امکانات فعال پلن', rights.map((f) => f.title).join('، ')],
            ['اعتبار اشتراک', number(salon.credit) + ' تومان'],
            [
              'کیف پول',
              <Link
                key="wallet"
                className={styles.link}
                href={{ pathname: '/admin', query: { tab: 'wallet', salon: id, from: 'salons' } }}
              >
                مشاهده گردش حساب <ChevronLeft size={15} />
              </Link>,
            ],
          ]}
        />
        {scheduled && (
          <div className={styles.nextPlan}>
            <h3>پلن بعدی {planName(scheduled.plan)}</h3>
            <p>
              از {dateTime(scheduled.startsAt)} تا {dateTime(scheduled.expiresAt)}
            </p>
            <p className={styles.hint}>
              برای ثبت اشتراک جدید باید این دوره شروع شود یا مالک سالن پیش از شروع آن را لغو کند.
            </p>
            <button
              className={styles.link}
              disabled={busy}
              onClick={() => open({ type: 'payments', id: scheduled.paymentId })}
            >
              جزئیات تراکنش
              <ChevronLeft size={15} />
            </button>
          </div>
        )}
        {canGrant && (
          <>
            <h3>ثبت اشتراک توسط مدیر</h3>
            <div className={styles.fields}>
              <div>
                پلن
                <Select
                  label="پلن"
                  value={plan}
                  onChange={(v) => setPlan(v as Plan)}
                  options={plans.map((p) => ({ value: p.id, label: p.name }))}
                  disabled={busy}
                />
              </div>
              <div>
                مدت
                <Select
                  label="مدت"
                  value={String(months)}
                  onChange={(v) => setMonths(Number(v))}
                  options={periods.map((m) => ({ value: String(m), label: number(m) + ' ماه' }))}
                  disabled={busy}
                />
              </div>
            </div>
          </>
        )}
        <div className={styles.buttons}>
          {canGrant && (
            <button className={styles.primary} disabled={busy} onClick={grantPlan}>
              ثبت اشتراک
            </button>
          )}
          <button
            className={suspended ? styles.primary : styles.warn}
            disabled={busy}
            onClick={() =>
              ask({
                title: toggle,
                icon: suspended ? Play : Pause,
                danger: !suspended,
                description: suspended ? (
                  <>
                    محدودیت دسترسی سالن «{salon.name}» برداشته می‌شود. اگر اشتراک اعتبار داشته باشد، سالن
                    دوباره می‌تواند از آن استفاده کند.
                  </>
                ) : (
                  <>
                    سالن «{salon.name}» تا زمان رفع تعلیق نمی‌تواند از اشتراکش استفاده کند. زمان اشتراک همچنان
                    می‌گذرد.
                  </>
                ),
                confirmLabel: toggle,
                changes: { suspended: !suspended },
                success: suspended ? 'تعلیق سالن برداشته شد.' : 'سالن تعلیق شد.',
              })
            }
          >
            {toggle}
          </button>
        </div>
      </>,
    )
  }

  if (type === 'users') {
    const user = data.users.find((u) => u.id === id)
    if (user) {
      const owned = data.salons.filter((s) => s.owner.id === user.id)
      return show(
        'مشخصات کاربر',
        <>
          <Details
            rows={[
              ['نام', user.name],
              ['شماره موبایل', mobile(user.phone)],
              ['نقش', userRole(user, owned.length > 0)],
            ]}
          />
          {!user.isAdmin && (
            <>
              {owned.length > 0 && <h3>سالن‌های ثبت‌شده</h3>}
              {owned.map((salon) => (
                <div key={salon.id}>{showSalon(salon.id)}</div>
              ))}
              <Link className={styles.secondary} href={'/admin?tab=salons&create=1&user=' + user.id}>
                ایجاد سالن برای این کاربر
              </Link>
            </>
          )}
        </>,
      )
    }
  }

  if (type === 'paymentReview') {
    const payment = data.paymentReviews.find((p) => p.id === id)
    if (payment)
      return show(
        'پرداخت نیازمند بررسی',
        <>
          <p className={styles.hint}>
            درگاه پرداخت، تراکنش را تأیید کرده است. وضعیت اشتراک هنگام بازگشت از درگاه تغییر کرده و این پرداخت
            روی اشتراک اعمال نشده است.
          </p>
          <Details
            rows={[
              ['سالن', showSalon(payment.salonId)],
              ['پلن درخواستی', planName(payment.plan)],
              ['مبلغ پرداختی', number(payment.amount) + ' تومان'],
              ['کد پیگیری', persianDigits(payment.refId)],
              ['زمان تأیید', dateTime(payment.createdAt)],
            ]}
          />
        </>,
      )
  }

  if (type === 'smsPayment') {
    const p = data.smsPayments.find((payment) => payment.id === id)
    if (p) {
      return show(
        paymentType(p),
        <>
          <p className={styles.hint}>این شارژ جدا از اشتراک سالن ثبت شده است.</p>
          <Details
            rows={[
              ['سالن', showSalon(p.salonId)],
              ['تاریخ ثبت', dateTime(p.createdAt)],
              ['تعداد پیامک', number(p.quantity)],
              ['قیمت هر پیامک', number(p.unitPrice) + ' تومان'],
              ['مبلغ کل', number(p.amount) + ' تومان'],
              ['روش پرداخت', paymentSource(p)],
              ...(p.refId ? [['کد پیگیری', persianDigits(p.refId)] as [string, string]] : []),
              [
                'شناسه',
                <bdi key="id" dir="ltr">
                  {id}
                </bdi>,
              ],
            ]}
          />
        </>,
      )
    }
  }

  if (type === 'payments') {
    const p = data.payments.find((payment) => payment.id === id)
    if (p) {
      const rows: [string, ReactNode][] = [
        ['سالن', showSalon(p.salonId)],
        ['نوع تراکنش', paymentType(p)],
        ['تاریخ ثبت', dateTime(p.createdAt)],
      ]
      if (p.previousPlan && p.previousPlan !== p.plan) rows.push(['پلن قبلی', planName(p.previousPlan)])
      rows.push(['پلن', planName(p.plan)], ['مدت', paymentTerm(p)])
      if (p.startsAt) rows.push(['شروع دوره', dateTime(p.startsAt)])
      if (p.expiresAt) rows.push(['پایان دوره', dateTime(p.expiresAt)])
      rows.push([p.action === 'upgrade' ? 'مابه‌التفاوت ارتقا' : 'ارزش اشتراک', number(p.amount) + ' تومان'])
      if (p.creditUsed) rows.push(['از اعتبار اشتراک', number(p.creditUsed) + ' تومان'])
      if (p.source === 'wallet' || p.source === 'zarinpal_sandbox')
        rows.push(['پرداخت با ' + paymentSource(p), number(p.amount - p.creditUsed) + ' تومان'])
      if (p.refId) rows.push(['شماره پیگیری', persianDigits(p.refId)])
      if (p.cancelledAt) {
        rows.push(['زمان لغو', dateTime(p.cancelledAt)], ['بازگشت به اعتبار', number(p.amount) + ' تومان'])
      }
      rows.push([
        'شناسه',
        <bdi key="id" dir="ltr">
          {id}
        </bdi>,
      ])
      return show(
        'جزئیات تراکنش',
        <>
          <p className={styles.hint}>
            {p.cancelledAt
              ? 'تغییر پلن قبل از شروع لغو شد. ارزش کامل دوره به اعتبار همین سالن برگشت.'
              : p.source === 'admin'
                ? 'مدیر میرای این اشتراک را بدون دریافت وجه ثبت کرده است.'
                : p.source === 'wallet'
                  ? 'هزینهٔ این اشتراک از کیف پول سالن پرداخت شده است.'
                  : p.source === 'zarinpal_sandbox'
                    ? 'پرداخت این اشتراک از طریق درگاه تأیید شده است.'
                    : p.source === 'credit' && p.creditUsed
                      ? 'هزینهٔ این دوره از اعتبار اشتراک سالن پرداخت شده است.'
                      : 'برای این تراکنش وجهی از حساب بانکی برداشت نشده است.'}
          </p>
          <Details rows={rows} />
        </>,
      )
    }
  }

  if (type === 'consultations') {
    const d = data.demos.find((request) => request.id === id)
    if (d)
      return show(
        'درخواست مشاوره',
        <>
          <Details
            rows={[
              ['نام', d.name],
              ['موبایل', mobile(d.phone)],
              ['سالن', d.salonName],
              ['زمان ترجیحی تماس', d.time],
              ['تاریخ درخواست', date(d.createdAt)],
            ]}
          />
          <div className={styles.buttons}>
            <a className={styles.secondary} href={'tel:' + d.phone}>
              <Phone size={16} />
              تماس
            </a>
            <button
              className={styles.primary}
              disabled={busy}
              onClick={() =>
                ask({
                  title: d.done ? 'بازگشت به صف پیگیری' : 'پایان پیگیری',
                  icon: d.done ? Undo2 : CircleCheck,
                  description: d.done ? (
                    <>درخواست مشاورهٔ «{d.name}» دوباره در صف پیگیری قرار می‌گیرد.</>
                  ) : (
                    <>درخواست مشاورهٔ «{d.name}» به‌عنوان پیگیری‌شده ثبت و از صف پیگیری خارج می‌شود.</>
                  ),
                  confirmLabel: d.done ? 'بازگرداندن به صف' : 'ثبت پیگیری',
                  changes: { done: !d.done },
                  success: 'وضعیت پیگیری به‌روزرسانی شد.',
                })
              }
            >
              {d.done ? 'بازگشت به صف پیگیری' : 'پیگیری شد'}
            </button>
          </div>
        </>,
      )
  }

  if (type === 'domains' && salon?.domain && salon.domainStatus) {
    const eligible = hasFeature(salon, 'domain')
    const address = <bdi dir="ltr">{salon.domain}</bdi>
    const reviewNote = (reject: boolean) => {
      if (!validNote(reject ? 'دلیل رد درخواست' : 'راهنمای اتصال')) return
      ask({
        title: reject ? 'رد درخواست دامنه' : 'ثبت راهنمای اتصال',
        icon: reject ? undefined : Globe,
        danger: reject,
        description: reject ? (
          <>
            درخواست اتصال {address} رد می‌شود. مالک «{salon.name}» دلیل زیر را می‌بیند.
          </>
        ) : (
          <>
            راهنمای اتصال {address} در پنل «{salon.name}» نمایش داده می‌شود. دامنه همچنان در انتظار تأیید
            می‌ماند.
          </>
        ),
        preview: text.trim(),
        confirmLabel: reject ? 'رد درخواست' : 'ثبت راهنما',
        changes: {
          domainStatus: reject ? 'rejected' : 'pending',
          domain: salon.domain,
          domainNote: text.trim(),
        },
        success: reject ? 'درخواست دامنه رد شد.' : 'راهنمای اتصال در پنل سالن ثبت شد.',
      })
    }
    return show(
      step === 'guide' ? 'راهنمای اتصال دامنه' : step === 'reject' ? 'رد درخواست دامنه' : 'بررسی دامنه',
      <>
        <Details
          rows={[
            [
              'دامنه',
              <bdi key="domain" dir="ltr">
                {salon.domain}
              </bdi>,
            ],
            ['سالن', showSalon(id)],
            ['وضعیت', domains[salon.domainStatus]],
            ['پلن', planName(salon.plan)],
          ]}
        />
        {salon.domainStatus === 'active' && !eligible && (
          <p className={styles.hint}>
            دامنه تأیید شده است. اتصال آن به اشتراک فعال با امکان دامنهٔ اختصاصی نیاز دارد.
          </p>
        )}
        {eligible &&
          salon.domainStatus !== 'rejected' &&
          salon.scheduled &&
          !includesFeature(salon.scheduled.plan, 'domain') && (
            <p className={styles.hint}>
              با شروع پلن {planName(salon.scheduled.plan)} در {dateTime(salon.scheduled.startsAt)}، اتصال
              دامنه غیرفعال می‌شود.
            </p>
          )}
        {salon.domainStatus !== 'pending' ? (
          salon.domainNote && <p className={styles.message}>{salon.domainNote}</p>
        ) : !eligible ? (
          <p className={styles.hint}>
            برای بررسی درخواست، سالن به اشتراک فعال با امکان دامنهٔ اختصاصی نیاز دارد.
          </p>
        ) : step === 'guide' ? (
          <>
            {note('مراحل اتصال و نام‌سرورهای این دامنه', 500, 5)}
            <p className={styles.hint}>
              راهنما در پنل مالک نمایش داده می‌شود. تا تأیید شما دامنه در حال بررسی می‌ماند.
            </p>
            {noteActions('ثبت راهنما', () => reviewNote(false))}
          </>
        ) : step === 'reject' ? (
          <>
            {note('دلیل رد درخواست برای مالک سالن', 500)}
            {noteActions('ثبت رد درخواست', () => reviewNote(true), true)}
          </>
        ) : (
          <>
            <p className={styles.hint}>پیش از تأیید، اتصال دامنه را به‌صورت دستی بررسی کنید.</p>
            <button
              type="button"
              className={styles.link}
              disabled={busy}
              onClick={() => {
                setText(salon.domainNote)
                setStep('guide')
              }}
            >
              {salon.domainNote ? 'ویرایش راهنمای اتصال' : 'ثبت راهنمای اتصال برای سالن'}
            </button>
            <div className={styles.buttons}>
              <button
                className={styles.primary}
                disabled={busy}
                onClick={() =>
                  ask({
                    title: 'تأیید دامنه',
                    icon: Globe,
                    description: (
                      <>
                        با تأیید شما، {address} برای «{salon.name}» فعال می‌شود. مالکیت دامنه، تنظیمات DNS و
                        گواهی امنیتی را بررسی کرده‌اید؟
                      </>
                    ),
                    confirmLabel: 'تأیید و فعال‌سازی',
                    changes: { domainStatus: 'active', domain: salon.domain, domainNote: '' },
                    success: 'دامنه تأیید شد.',
                  })
                }
              >
                تأیید دامنه
              </button>
              <button
                className={styles.warn}
                disabled={busy}
                onClick={() => {
                  setText('')
                  setStep('reject')
                }}
              >
                رد درخواست
              </button>
            </div>
          </>
        )}
      </>,
    )
  }

  if (type === 'tickets') {
    const ticket = data.tickets.find((t) => t.id === id)
    if (ticket)
      return show(
        'پیام فرم تماس با ما',
        <>
          <Details
            rows={[
              ['فرستنده', ticket.name],
              [
                'شماره تماس',
                <a className={styles.link} key="tel" href={'tel:' + ticket.phone}>
                  {mobile(ticket.phone)}
                </a>,
              ],
              ['تاریخ', date(ticket.createdAt)],
            ]}
          />
          <p className={styles.message}>{ticket.message}</p>
          {ticket.reply ? (
            <>
              <h3>یادداشت داخلی</h3>
              <p className={styles.message}>{ticket.reply}</p>
            </>
          ) : (
            <>
              {note('یادداشت پیگیری', 3000)}
              <p className={styles.hint}>
                پس از تماس با فرستنده، نتیجه را ثبت کنید. این یادداشت فقط برای مدیران میرای نمایش داده می‌شود.
              </p>
              <button
                className={styles.primary}
                disabled={busy}
                onClick={() => {
                  if (!validNote('یادداشت پیگیری')) return
                  ask({
                    title: 'ثبت نتیجهٔ پیگیری',
                    icon: CircleCheck,
                    description: (
                      <>این یادداشت برای پیام «{ticket.name}» ثبت می‌شود. فقط مدیران میرای آن را می‌بینند.</>
                    ),
                    preview: text.trim(),
                    confirmLabel: 'ثبت نتیجه',
                    changes: { reply: text.trim() },
                    success: 'نتیجه پیگیری ثبت شد.',
                  })
                }}
              >
                ثبت نتیجه
              </button>
            </>
          )}
        </>,
      )
  }

  return show('جزئیات', <Alert>این مورد دیگر در دسترس نیست.</Alert>)
}

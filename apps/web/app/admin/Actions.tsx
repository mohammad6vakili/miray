import { Textarea } from '@/components/Inputs'
import { useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, Phone } from 'lucide-react'
import { plans, type AdminData, type Plan } from '@/lib/api'
import { FieldError, Select, validation } from '@/components/Controls'
import { domains, mobile, planName, salonStatus, status, userRole, type Detail } from './Records'
import { Alert, date, Details, Dialog, number } from './ui'
import styles from './admin.module.css'

type Props = {
  busy: boolean
  data: AdminData
  detail: Detail
  open: (detail: Detail) => void
  onClose: () => void
  update: (path: string, changes: object, message: string) => Promise<void>
}

export function Actions({ busy, data, detail: { type, id }, open, onClose, update }: Props) {
  const salon = data.salons.find((s) => s.id === id)
  const [plan, setPlan] = useState<Plan>(salon?.plan ?? 'base')
  const [months, setMonths] = useState(1)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [step, setStep] = useState<'grant' | 'suspend' | 'approve' | 'reject' | 'guide' | null>(null)
  const grant = useRef<{ plan: Plan; months: number; requestId: string } | null>(null)

  const field = useRef<HTMLTextAreaElement>(null)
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

  function confirm(label: string, callback: () => void, destructive = false) {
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
        <button
          type="button"
          className={styles.secondary}
          onClick={() => {
            setStep(null)
            setError('')
          }}
          disabled={busy}
        >
          بازگشت
        </button>
      </div>
    )
  }

  function show(title: string, contents: ReactNode) {
    return (
      <Dialog title={title} onClose={onClose} busy={busy}>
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
    const suspended = salon.suspended
    const toggle = suspended ? 'رفع تعلیق' : 'تعلیق سالن'
    function grantPlan() {
      if (!grant.current || grant.current.plan !== plan || grant.current.months !== months) {
        grant.current = { plan, months, requestId: crypto.randomUUID() }
      }
      void update('salons/' + id, grant.current, 'اشتراک سالن به‌روزرسانی شد.')
    }
    return show(
      salon.name,
      <>
        <Details
          rows={[
            ['مالک', salon.owner.name || 'بدون نام'],
            ['موبایل مالک', mobile(salon.owner.phone)],
            ['تلفن سالن', salon.phone && mobile(salon.phone)],
            ['نشانی', [salon.city, salon.address].filter(Boolean).join('، ')],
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
            ['پایان اشتراک', date(salon.expiresAt)],
          ]}
        />
        {step === 'suspend' ? (
          <>
            <p>
              {suspended
                ? 'تعلیق این سالن برداشته شود؟'
                : 'با تعلیق این سالن امکان استفاده از اشتراک متوقف می‌شود. ادامه می‌دهید؟'}
            </p>
            {confirm(
              toggle,
              () =>
                update(
                  'salons/' + id,
                  { suspended: !suspended },
                  suspended ? 'تعلیق سالن برداشته شد.' : 'سالن تعلیق شد.',
                ),
              !suspended,
            )}
          </>
        ) : step === 'grant' ? (
          <>
            <p>
              اشتراک <b>{planName(plan)}</b> به مدت <b>{number(months)} ماه</b> برای {salon.name} بدون دریافت
              وجه ثبت شود؟
            </p>
            {status(salon) === 'فعال' && (
              <p className={styles.hint}>
                {salon.plan === plan
                  ? 'مدت جدید به اعتبار فعلی افزوده می‌شود.'
                  : 'پلن از همین حالا تغییر می‌کند. مدت باقی‌مانده با توجه به نسبت قیمت دو پلن محاسبه می‌شود.'}
              </p>
            )}
            {confirm('تأیید و ثبت اشتراک', grantPlan)}
          </>
        ) : (
          <>
            {!suspended && (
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
                      options={[1, 3, 6, 12].map((m) => ({ value: String(m), label: number(m) + ' ماه' }))}
                      disabled={busy}
                    />
                  </div>
                </div>
              </>
            )}
            <div className={styles.buttons}>
              {!suspended && (
                <button className={styles.primary} disabled={busy} onClick={() => setStep('grant')}>
                  ثبت اشتراک
                </button>
              )}
              <button
                className={suspended ? styles.primary : styles.warn}
                disabled={busy}
                onClick={() => setStep('suspend')}
              >
                {toggle}
              </button>
            </div>
          </>
        )}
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
              ['نقش', userRole(user)],
            ]}
          />
          <h3>سالن‌های کاربر</h3>
          {owned.length ? (
            owned.map((s) => showSalon(s.id))
          ) : (
            <p className={styles.hint}>هنوز سالنی ساخته نشده است.</p>
          )}
        </>,
      )
    }
  }

  if (type === 'payments') {
    const p = data.payments.find((payment) => payment.id === id)
    if (p)
      return show(
        'جزئیات تراکنش',
        <Details
          rows={[
            ['سالن', showSalon(p.salonId)],
            [
              'شناسه',
              <bdi key="id" dir="ltr">
                {id}
              </bdi>,
            ],
            ['پلن', planName(p.plan)],
            ['مدت', number(p.months) + ' ماه'],
            ['ارزش اشتراک', number(p.amount) + ' تومان'],
            ['نوع', p.source === 'admin' ? 'ثبت توسط مدیر' : 'بدون برداشت وجه'],
            ['تاریخ', date(p.createdAt)],
          ]}
        />,
      )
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
              onClick={() => update('demos/' + id, { done: !d.done }, 'وضعیت پیگیری به‌روزرسانی شد.')}
            >
              {d.done ? 'بازگشت به صف پیگیری' : 'پیگیری شد'}
            </button>
          </div>
        </>,
      )
  }

  if (type === 'domains' && salon?.domain && salon.domainStatus) {
    const eligible = status(salon) === 'فعال' && salon.plan !== 'base'
    function review(approve: boolean) {
      if (!approve && !validNote('دلیل رد درخواست')) return
      void update(
        'salons/' + id,
        {
          domainStatus: approve ? 'active' : 'rejected',
          domain: salon?.domain,
          domainNote: text.trim(),
        },
        approve ? 'دامنه تأیید شد.' : 'درخواست دامنه رد شد.',
      )
    }
    return show(
      'بررسی دامنه',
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
        {salon.domainStatus !== 'pending' ? (
          salon.domainNote && <p className={styles.message}>{salon.domainNote}</p>
        ) : !eligible ? (
          <p className={styles.hint}>
            برای تأیید یا رد دامنه، سالن به اشتراک فعال حرفه‌ای یا بی‌نهایت نیاز دارد.
          </p>
        ) : step === 'guide' ? (
          <>
            {note('مراحل اتصال و نام‌سرورهای این دامنه', 500, 5)}
            <p className={styles.hint}>
              راهنما در پنل مالک نمایش داده می‌شود. تا تأیید شما دامنه در حال بررسی می‌ماند.
            </p>
            {confirm('ثبت راهنما', () => {
              if (!validNote('راهنمای اتصال')) return
              void update(
                'salons/' + id,
                { domain: salon.domain, domainStatus: 'pending', domainNote: text.trim() },
                'راهنمای اتصال در پنل سالن ثبت شد.',
              )
            })}
          </>
        ) : step === 'approve' ? (
          <>
            <p>
              مالکیت دامنه، تنظیمات DNS و گواهی امنیتی را بررسی کرده‌اید؟ بعد از تأیید، دامنه برای سالن فعال
              نمایش داده می‌شود.
            </p>
            {confirm('بررسی کردم، تأیید دامنه', () => review(true))}
          </>
        ) : step === 'reject' ? (
          <>
            {note('دلیل رد درخواست برای مالک سالن', 500)}
            {confirm('ثبت رد درخواست', () => review(false), true)}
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
                onClick={() => {
                  setText('')
                  setStep('approve')
                }}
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
        ticket.salonId ? 'پیام پشتیبانی' : 'تماس با ما',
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
              ['مبدأ', ticket.salonId ? showSalon(ticket.salonId) : 'فرم تماس با ما'],
              ['تاریخ', date(ticket.createdAt)],
            ]}
          />
          <p className={styles.message}>{ticket.message}</p>
          {ticket.reply ? (
            <>
              <h3>{ticket.salonId ? 'پاسخ ارسال‌شده' : 'یادداشت داخلی'}</h3>
              <p className={styles.message}>{ticket.reply}</p>
            </>
          ) : (
            <>
              {note(ticket.salonId ? 'پاسخ به سالن' : 'یادداشت پیگیری', 3000)}
              <p className={styles.hint}>
                {ticket.salonId
                  ? 'پاسخ در پنل سالن نمایش داده می‌شود.'
                  : 'بعد از تماس با این کاربر، نتیجه را ثبت کنید. این یادداشت فقط به مدیران میرای نمایش داده می‌شود.'}
              </p>
              <button
                className={styles.primary}
                disabled={busy}
                onClick={() => {
                  if (!validNote(ticket.salonId ? 'پاسخ' : 'یادداشت پیگیری')) return
                  void update(
                    'tickets/' + id,
                    { reply: text.trim() },
                    ticket.salonId ? 'پاسخ برای سالن ثبت شد.' : 'نتیجه پیگیری ثبت شد.',
                  )
                }}
              >
                {ticket.salonId ? 'ارسال پاسخ' : 'ثبت نتیجه'}
              </button>
            </>
          )}
        </>,
      )
  }

  return show('جزئیات', <Alert>این مورد دیگر در دسترس نیست.</Alert>)
}

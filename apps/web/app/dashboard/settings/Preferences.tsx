import { useId, useRef, useState, type FormEvent } from 'react'
import { BellRing, CalendarDays, ChevronLeft, Settings2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError, Select } from '@/components/Controls'
import { TomanInput } from '@/components/Inputs'
import { maxDepositToman, preferenceChoices, type SalonPreferences } from '@/lib/api'
import { Dialog, fa } from '../shared'
import s from '../dashboard.module.css'
import c from './Preferences.module.css'

export type PreferenceGroup = 'booking' | 'reminders'
const titles = { booking: 'رزرو و بیعانه', reminders: 'پیامک و یادآوری' }

const duration = (minutes: number) =>
  minutes % 1440 === 0
    ? fa(minutes / 1440) + ' روز'
    : minutes % 60 === 0
      ? fa(minutes / 60) + ' ساعت'
      : fa(minutes) + ' دقیقه'

const reminder = (minutes: number) => (minutes ? duration(minutes) + ' قبل از نوبت' : 'بدون یادآوری')
const deposit = (amount: number) => (amount ? fa(amount) + ' تومان بیعانه' : 'بدون بیعانه')

export function PreferenceLinks({
  value,
  open,
  readOnly,
}: {
  value: SalonPreferences
  open: (group: PreferenceGroup) => void
  readOnly: boolean
}) {
  const rows = [
    {
      id: 'booking',
      Icon: CalendarDays,
      summary: fa(value.bookingWindowDays) + ' روز آینده، ' + deposit(value.depositToman),
    },
    {
      id: 'reminders',
      Icon: BellRing,
      summary: value.reminderMinutes
        ? reminder(value.reminderMinutes)
        : value.notifyOnBooking
          ? 'فقط پیام ثبت نوبت'
          : 'خاموش',
    },
  ] as const
  return (
    <section className={s.panel + ' ' + c.panel} aria-label="تنظیمات نوبت‌ها">
      <h2>تنظیمات نوبت‌ها</h2>
      {rows.map(({ id, Icon, summary }) => (
        <button
          key={id}
          className={c.link}
          type="button"
          onClick={() => open(id)}
          disabled={readOnly}
          aria-haspopup="dialog"
        >
          <span className={s.icon + ' ' + (id === 'booking' ? s.rose : s.violet)}>
            <Icon size={18} />
          </span>
          <span className={s.grow}>
            <strong>{titles[id]}</strong>
            <span className={s.subtle}>{summary}</span>
          </span>
          {!readOnly && <ChevronLeft size={17} />}
        </button>
      ))}
    </section>
  )
}

type Props = {
  group: PreferenceGroup
  value: SalonPreferences
  busy: boolean
  close: () => void
  save: (next: SalonPreferences, previous: SalonPreferences) => void
}
export function Preferences({ group, value, busy, close, save }: Props) {
  const [initial] = useState(value)
  const [draft, setDraft] = useState(initial)
  const [confirm, setConfirm] = useState(false)
  const amount = useRef<HTMLInputElement>(null)
  const issue = useId()
  const invalid = draft.depositToman > maxDepositToman
  const booking = group === 'booking'
  function choice(key: keyof typeof preferenceChoices, label: string, format: (n: number) => string) {
    return (
      <div className={s.field}>
        <span>{label}</span>
        <Select
          label={label}
          value={String(draft[key])}
          disabled={busy}
          options={preferenceChoices[key].map((n) => ({ value: String(n), label: format(n) }))}
          onChange={(next) => setDraft({ ...draft, [key]: Number(next) })}
        />
      </div>
    )
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (invalid) return amount.current?.focus()
    if ((Object.keys(draft) as (keyof SalonPreferences)[]).every((k) => draft[k] === initial[k]))
      return close()
    if (!booking || draft.depositToman !== initial.depositToman) return setConfirm(true)
    save(draft, initial)
  }
  return (
    <Dialog title={titles[group]} close={close} busy={busy}>
      <form noValidate onSubmit={submit} className={s.stack}>
        {booking ? (
          <>
            {choice('bookingWindowDays', 'بازهٔ قابل رزرو', (n) => fa(n) + ' روز آینده')}
            {choice('minimumNoticeMinutes', 'حداقل فاصله تا شروع نوبت', (n) =>
              n ? duration(n) : 'بدون محدودیت',
            )}
            {choice('slotMinutes', 'فاصلهٔ زمان‌های پیشنهادی', duration)}
            <label className={s.field}>
              بیعانهٔ پیش‌فرض (تومان)
              <TomanInput
                ref={amount}
                value={draft.depositToman || null}
                placeholder="بدون بیعانه"
                disabled={busy}
                aria-invalid={invalid}
                aria-describedby={invalid ? issue : undefined}
                onValueChange={(n) => setDraft({ ...draft, depositToman: n ?? 0 })}
              />
              <FieldError
                id={issue}
                message={invalid ? 'مبلغ را تا ' + fa(maxDepositToman) + ' تومان وارد کنید.' : ''}
              />
            </label>
          </>
        ) : (
          <>
            <button
              type="button"
              className={c.toggle}
              role="switch"
              aria-checked={draft.notifyOnBooking}
              disabled={busy}
              onClick={() => setDraft({ ...draft, notifyOnBooking: !draft.notifyOnBooking })}
            >
              پیامک تأیید نوبت به مشتری <span aria-hidden />
            </button>
            {choice('reminderMinutes', 'یادآوری پیامکی به مشتری', reminder)}
          </>
        )}
        <p className={s.subtle}>
          {booking
            ? 'این تنظیمات برای همهٔ شعبه‌ها ذخیره می‌شود و پس از راه‌اندازی رزرو آنلاین به کار می‌رود.'
            : 'این تنظیمات برای زمان راه‌اندازی نوبت‌دهی ذخیره می‌شود. فعلاً پیامی ارسال نمی‌شود و شارژی کم نخواهد شد.'}
        </p>
        <button className={s.primary} disabled={busy}>
          {busy ? 'در حال ذخیره…' : 'ذخیره تغییرات'}
        </button>
      </form>
      {confirm && (
        <ConfirmDialog
          title={booking ? 'تغییر بیعانهٔ پیش‌فرض' : 'تغییر تنظیمات پیامک'}
          description="این انتخاب برای همهٔ شعبه‌های سالن ذخیره شود؟"
          icon={booking ? Settings2 : BellRing}
          preview={
            booking ? (
              deposit(draft.depositToman)
            ) : (
              <>
                پیامک تأیید نوبت {draft.notifyOnBooking ? 'روشن' : 'خاموش'}
                <br />
                {reminder(draft.reminderMinutes)}
              </>
            )
          }
          confirmLabel="ذخیره تغییرات"
          busy={busy}
          onCancel={() => setConfirm(false)}
          onConfirm={() => save(draft, initial)}
        />
      )}
    </Dialog>
  )
}

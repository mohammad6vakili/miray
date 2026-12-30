import { useId, useRef, useState, type FormEvent } from 'react'
import { Copy, Minus, Plus, Trash2, Undo2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError } from '@/components/Controls'
import { Input } from '@/components/Inputs'
import { branchTime, englishDigits, isBranchHours, type BranchHours } from '@/lib/api'
import s from '../dashboard.module.css'
import h from './HoursEditor.module.css'

type Props = {
  hours: BranchHours | null
  staff?: { branchHours: BranchHours | null }
  busy: boolean
  save: (hours: BranchHours | null) => void
  close: () => void
}

type Day = { open: boolean; shifts: BranchHours[number] }
const days = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']
const suggested = [{ start: '09:00', end: '18:00' }]

// Numeric phone keyboards often have no colon. Accept 9, 930 and 09:30.
export function time(text: string) {
  const match = /^(\d{1,2})(?::?(\d{2}))?$/.exec(text)
  return match ? match[1].padStart(2, '0') + ':' + (match[2] ?? '00') : text
}

export function issue(shifts: Day['shifts'], index: number) {
  const { start, end } = shifts[index]
  const validStart = branchTime.test(start)
  const previousEnd = shifts[index - 1]?.end
  const formatError = 'ساعت را مثل ۰۹:۳۰ وارد کنید.'
  const startError = !validStart
    ? formatError
    : previousEnd && branchTime.test(previousEnd) && start < previousEnd
      ? 'شیفت دوم را بعد از شیفت اول بگذارید.'
      : ''
  const endError = !branchTime.test(end)
    ? formatError
    : validStart && end <= start
      ? 'پایان باید بعد از شروع باشد.'
      : ''
  if (startError || endError) return { start: startError, end: endError }
}

type ShiftProps = {
  day: string
  shifts: Day['shifts']
  index: number
  busy: boolean
  error: ReturnType<typeof issue>
  change: (shifts: Day['shifts']) => void
}

export function ShiftFields({ day, shifts, index, busy, error, change }: ShiftProps) {
  const errorId = useId()
  const second = index === 1
  const action = (second ? 'حذف' : 'افزودن') + ' شیفت دوم ' + day

  function field(key: 'start' | 'end') {
    const value = shifts[index][key]
    function edit(next: string) {
      if (next !== value) change(shifts.map((item, n) => (n === index ? { ...item, [key]: next } : item)))
    }

    const message = error?.[key]
    const id = errorId + '-' + key
    return (
      <div className={h.timeField}>
        <Input
          aria-label={(key === 'start' ? 'شروع' : 'پایان') + (second ? ' شیفت دوم ' : ' شیفت اول ') + day}
          aria-invalid={!!message}
          aria-describedby={message ? id : undefined}
          autoComplete="off"
          dir="ltr"
          inputMode="numeric"
          maxLength={5}
          placeholder={key === 'start' ? '۰۹:۰۰' : '۱۸:۰۰'}
          disabled={busy}
          value={value}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => edit(englishDigits(event.currentTarget.value))}
          onBlur={() => edit(time(value))}
        />
        <FieldError id={id} message={message} />
      </div>
    )
  }

  return (
    <div className={h.shift + ' ' + h.times + ' ' + s.field}>
      {field('start')}
      <span>تا</span>
      {field('end')}
      {(second || shifts.length === 1) && (
        <button
          type="button"
          disabled={busy}
          aria-label={action}
          title={action}
          onClick={() => change(second ? [shifts[0]] : [...shifts, { start: '', end: '' }])}
        >
          {second ? <Minus size={17} /> : <Plus size={17} />}
        </button>
      )}
    </div>
  )
}

export function HoursEditor({ hours, staff, busy, save, close }: Props) {
  const form = useRef<HTMLFormElement>(null)
  const [removing, setRemoving] = useState(false)
  const [checked, setChecked] = useState<number | 'all' | null>(null)
  const [beforeCopy, setBeforeCopy] = useState<Day[] | null>(null)
  const [week, setWeek] = useState<Day[]>(() =>
    days.map((_, i) => {
      const shifts = hours?.[i] ?? staff?.branchHours?.[i] ?? (i === 6 ? [] : suggested)
      return { open: shifts.length > 0, shifts: shifts.length ? shifts : suggested }
    }),
  )
  const schedule = week.map(({ open, shifts }) =>
    open ? shifts.map(({ start, end }) => ({ start: time(start), end: time(end) })) : [],
  )
  const first = week.findIndex((day) => day.open)

  function update(i: number, change: Partial<Day>) {
    setBeforeCopy(null)
    setWeek(week.map((day, j) => (j === i ? { ...day, ...change } : day)))
  }

  function validate(target: number | 'all') {
    if (target === 'all' && isBranchHours(schedule)) return true
    if (target !== 'all' && !schedule[target].some((_, i) => issue(schedule[target], i))) return true
    setChecked((current) => (current === 'all' ? 'all' : target))
    requestAnimationFrame(() => {
      const field = form.current?.querySelector<HTMLInputElement>('input[aria-invalid=true]')
      field?.focus({ preventScroll: true })
      field?.scrollIntoView({ block: 'center' })
    })
    return false
  }

  function copy() {
    if (beforeCopy) {
      setWeek(beforeCopy)
      setBeforeCopy(null)
    } else if (validate(first)) {
      setBeforeCopy(week)
      setWeek(week.map((day) => (day.open ? { open: true, shifts: schedule[first] } : day)))
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!busy && validate('all')) save(schedule)
  }

  return (
    <form ref={form} noValidate onSubmit={submit} className={h.form}>
      <p className={s.subtle}>
        {!hours && (staff?.branchHours ? 'ساعت‌های شعبه نمایش داده شده‌اند. ' : 'ساعت‌ها پیشنهادی‌اند. ')}
        {staff && 'شیفت‌ها در محدودهٔ ساعت کاری هر شعبه اعمال می‌شوند. '}
        برای شیفت دوم + را بزنید.
      </p>
      {week.filter((day) => day.open).length > 1 && (
        <button className={h.copy} type="button" disabled={busy} onClick={copy}>
          {beforeCopy ? (
            <>
              <Undo2 size={15} /> بازگرداندن ساعت‌های قبلی
            </>
          ) : (
            <>
              <Copy size={15} /> کپی ساعت {days[first]} برای بقیهٔ روزهای کاری
            </>
          )}
        </button>
      )}
      {week.map(({ open, shifts }, i) => (
        <div className={h.day} key={days[i]}>
          <button
            type="button"
            role="switch"
            className={h.toggle}
            aria-checked={open}
            disabled={busy}
            onClick={() => update(i, { open: !open })}
          >
            {days[i]} <span />
          </button>
          {open ? (
            <div>
              {shifts.map((_, index) => (
                <ShiftFields
                  key={index}
                  day={days[i]}
                  shifts={shifts}
                  index={index}
                  busy={busy}
                  error={checked === 'all' || checked === i ? issue(schedule[i], index) : undefined}
                  change={(shifts) => update(i, { shifts })}
                />
              ))}
            </div>
          ) : (
            <span className={h.closed}>{staff ? 'بدون شیفت' : 'تعطیل'}</span>
          )}
        </div>
      ))}
      <div className={h.actions}>
        <button className={s.primary} disabled={busy}>
          {busy ? 'در حال ذخیره…' : 'ذخیره'}
        </button>
        <button type="button" className={s.secondary} disabled={busy} onClick={close}>
          انصراف
        </button>
        {hours && (
          <button type="button" className={h.clear} disabled={busy} onClick={() => setRemoving(true)}>
            {staff ? <Undo2 size={16} /> : <Trash2 size={16} />} {staff ? 'طبق شعبه' : 'پاک کردن'}
          </button>
        )}
      </div>
      {removing && (
        <ConfirmDialog
          title={staff ? 'بازگشت به ساعت کاری شعبه' : 'پاک کردن ساعت کاری'}
          description={
            staff
              ? 'شیفت‌های هفتگی این همکار پاک می‌شوند و ساعت کاری هر شعبه جایگزین آن‌ها می‌شود. مرخصی‌ها و ساعت‌های ویژه باقی می‌مانند.'
              : 'ساعت کاری همهٔ روزهای این شعبه پاک شود؟'
          }
          confirmLabel={staff ? 'بازگشت به برنامهٔ شعبه' : 'پاک کردن'}
          danger
          icon={staff ? Undo2 : Trash2}
          busy={busy}
          onCancel={() => setRemoving(false)}
          onConfirm={() => save(null)}
        />
      )}
    </form>
  )
}

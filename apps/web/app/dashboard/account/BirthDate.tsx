'use client'

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Select } from '@/components/Controls'
import { Modal } from '@/components/Modal'
import { earliestBirthDate, formatNumber, persianDigits, tehranDay } from '@/lib/api'
import { persianDateParts, persianMonth, persianMonthAt, shiftDay } from '../settings/calendar'
import s from './BirthDate.module.css'

const dateLabel = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const months = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
]
const weekdays = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']
const keys: Record<string, number> = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 7, ArrowUp: -7 }

type Props = {
  value: string | null
  onChange: (value: string | null) => void
  disabled: boolean
}

function Calendar({ value, onChange, close }: Omit<Props, 'disabled'> & { close: () => void }) {
  const today = tehranDay()
  const [cursor, setCursor] = useState(value ?? today)
  const titleId = useId()
  const focusDay = useRef(false)
  const activeDay = useRef<HTMLButtonElement>(null)
  const { year, month } = persianDateParts(cursor)
  const earliest = persianDateParts(earliestBirthDate)
  const latest = persianDateParts(today)
  const calendar = persianMonth(cursor)
  const years = Array.from({ length: latest.year - earliest.year + 1 }, (_, index) => {
    const item = latest.year - index
    return { value: String(item), label: persianDigits(String(item)) }
  })
  const monthOptions = months.flatMap((label, index) =>
    (year === earliest.year && index < earliest.month - 1) || (year === latest.year && index >= latest.month)
      ? []
      : [{ value: String(index + 1), label }],
  )

  useLayoutEffect(() => {
    if (!focusDay.current) return
    focusDay.current = false
    activeDay.current?.focus()
  }, [cursor])

  function bounded(day: string) {
    return day > today ? today : day < earliestBirthDate ? earliestBirthDate : day
  }

  function changeYear(value: string) {
    setCursor(bounded(persianMonthAt(Number(value), month)))
  }

  function move(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const offset = keys[event.key]
    if (offset === undefined) return
    event.preventDefault()
    const next = bounded(shiftDay(day, offset))
    if (next === cursor) return
    focusDay.current = true
    setCursor(next)
  }

  return (
    <Modal titleId={titleId} className={s.calendar} onClose={close} busy={false}>
      <header className={s.heading}>
        <div>
          <h2 id={titleId}>انتخاب تاریخ تولد</h2>
          <p>سال، ماه و روز را از تقویم شمسی انتخاب کنید.</p>
        </div>
        <button type="button" className={s.icon} onClick={close} aria-label="بستن">
          <X size={19} />
        </button>
      </header>
      <div className={s.controls}>
        <Select
          label="سال"
          value={String(year)}
          options={years}
          searchPlaceholder="جست‌وجوی سال"
          onChange={changeYear}
        />
        <Select
          label="ماه"
          value={String(month)}
          options={monthOptions}
          onChange={(item) => setCursor(bounded(persianMonthAt(year, Number(item))))}
        />
      </div>
      <div className={s.month}>
        <button
          type="button"
          className={s.icon}
          aria-label="ماه قبل"
          disabled={calendar.previous < earliestBirthDate}
          onClick={() => setCursor(bounded(calendar.previous))}
        >
          <ChevronRight size={19} />
        </button>
        <strong aria-live="polite">{calendar.label}</strong>
        <button
          type="button"
          className={s.icon}
          aria-label="ماه بعد"
          disabled={calendar.next > today}
          onClick={() => setCursor(calendar.next)}
        >
          <ChevronLeft size={19} />
        </button>
      </div>
      <div className={s.days} role="group" aria-label="روزهای ماه">
        {weekdays.map((label) => (
          <span key={label} aria-hidden>
            {label.charAt(0)}
          </span>
        ))}
        {calendar.days.map((day, index) => (
          <button
            key={day}
            ref={day === cursor ? activeDay : undefined}
            type="button"
            style={index === 0 ? { gridColumnStart: calendar.offset + 1 } : undefined}
            aria-label={dateLabel.format(new Date(day))}
            aria-pressed={day === value}
            aria-current={day === today ? 'date' : undefined}
            disabled={day < earliestBirthDate || day > today}
            tabIndex={day === cursor ? 0 : -1}
            onKeyDown={(event) => move(event, day)}
            onClick={() => {
              onChange(day)
              close()
            }}
          >
            {formatNumber(index + 1)}
          </button>
        ))}
      </div>
    </Modal>
  )
}

export function BirthDate({ value, onChange, disabled }: Props) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = () => {
    setOpen(false)
    requestAnimationFrame(() => trigger.current?.focus())
  }
  return (
    <div className={s.field}>
      <span className={s.label} id={id + 'label'}>
        تاریخ تولد <small>اختیاری</small>
      </span>
      <div className={s.input}>
        <button
          ref={trigger}
          type="button"
          className={s.trigger}
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-labelledby={id + 'label ' + id + 'value'}
          onClick={() => setOpen(true)}
        >
          <CalendarDays size={18} aria-hidden />
          <span id={id + 'value'} data-empty={!value}>
            {value ? dateLabel.format(new Date(value)) : 'انتخاب تاریخ تولد'}
          </span>
        </button>
        {value && (
          <button
            className={s.clear}
            type="button"
            aria-label="پاک کردن تاریخ تولد"
            disabled={disabled}
            onClick={() => {
              onChange(null)
              trigger.current?.focus()
            }}
          >
            <X size={17} />
          </button>
        )}
      </div>
      {open && <Calendar value={value} onChange={onChange} close={close} />}
    </div>
  )
}

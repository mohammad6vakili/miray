import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { FieldError } from '@/components/Controls'
import { date, fa } from '../shared'
import { contains, persianMonth, shiftDay, tehranDay, type DateRange } from './calendar'
import c from './Exceptions.module.css'

type Props = {
  value?: DateRange
  onChange: (range: DateRange) => void
  reserved: DateRange[]
  error?: string
  busy: boolean
}

export function dateRange({ start, end }: DateRange) {
  return start === end ? date(start) : date(start) + ' تا ' + date(end)
}

const keys: Record<string, number> = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 7, ArrowUp: -7 }

export function ExceptionCalendar({ value, onChange, error, reserved, busy }: Props) {
  const today = tehranDay()
  const errorId = useId()
  const grid = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState(value?.start ?? today)
  const [extend, setExtend] = useState(false)
  const month = persianMonth(cursor)
  const keyboardMove = useRef(false)
  useLayoutEffect(() => {
    if (keyboardMove.current) {
      grid.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus()
      keyboardMove.current = false
    }
  }, [cursor])

  function choose(day: string) {
    setCursor(day)
    if (extend && !error && value && day >= value.start) {
      onChange({ start: value.start, end: day })
      setExtend(false)
    } else {
      onChange({ start: day, end: day })
      setExtend(true)
    }
  }

  function move(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const offset = keys[event.key]
    if (!offset) return
    event.preventDefault()
    keyboardMove.current = true
    setCursor(shiftDay(day, offset))
  }

  return (
    <div>
      <div className={c.dateHeading}>
        <strong aria-live="polite">{value ? dateRange(value) : 'تاریخ را انتخاب کنید'}</strong>
        <button type="button" className={c.today} disabled={busy} onClick={() => choose(today)}>
          امروز
        </button>
      </div>
      <div
        className={c.calendar}
        role="group"
        aria-label="انتخاب تاریخ"
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
      >
        <div className={c.month}>
          <button
            type="button"
            disabled={busy}
            aria-label="ماه قبل"
            onClick={() => setCursor(month.previous)}
          >
            <ChevronRight size={17} />
          </button>
          <strong aria-live="polite">{month.label}</strong>
          <button type="button" disabled={busy} aria-label="ماه بعد" onClick={() => setCursor(month.next)}>
            <ChevronLeft size={17} />
          </button>
        </div>
        <div className={c.days} ref={grid}>
          {['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'].map((label) => (
            <span key={label} aria-hidden>
              {label}
            </span>
          ))}
          {month.days.map((day, i) => {
            const taken = reserved.some((range) => contains(range, day))
            return (
              <button
                type="button"
                disabled={busy}
                key={day}
                style={i === 0 ? { gridColumnStart: month.offset + 1 } : undefined}
                aria-current={day === today ? 'date' : undefined}
                aria-label={date(day) + (taken ? '، برنامه دارد' : '')}
                aria-pressed={!!value && contains(value, day)}
                tabIndex={day === cursor ? 0 : -1}
                data-edge={day === value?.start || day === value?.end}
                data-reserved={taken}
                onClick={() => choose(day)}
                onKeyDown={(event) => move(event, day)}
              >
                {fa(i + 1)}
              </button>
            )
          })}
        </div>
      </div>
      {error ? (
        <FieldError id={errorId} message={error} />
      ) : (
        <p className={c.help}>
          {extend
            ? 'برای چند روز، روز آخر را هم انتخاب کنید.'
            : 'برای چند روز، روز اول و آخر را انتخاب کنید.'}
        </p>
      )}
    </div>
  )
}

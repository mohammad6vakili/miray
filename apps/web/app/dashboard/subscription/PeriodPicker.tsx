import { periods, type Period } from '@/lib/api'
import { fa } from '../shared'
import b from './Subscription.module.css'

export function PeriodPicker({
  value,
  onChange,
  disabled,
}: {
  value: Period
  onChange: (period: Period) => void
  disabled?: boolean
}) {
  return (
    <div className={b.periods} role="group" aria-label="مدت اشتراک">
      {periods.map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          aria-pressed={value === n}
          disabled={disabled}
        >
          {fa(n)} ماه
        </button>
      ))}
    </div>
  )
}

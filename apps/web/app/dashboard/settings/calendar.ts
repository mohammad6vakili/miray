import type { BranchException } from '@/lib/api'
export { tehranDay } from '../../../../../packages/contracts'

// Instants are interpreted in Tehran only when finding "today". A branch exception is
// a civil day, represented as YYYY-MM-DD; UTC arithmetic keeps it timezone-free.
const dayNumber = new Intl.DateTimeFormat('en-US-u-ca-persian', { day: 'numeric', timeZone: 'UTC' })
const monthName = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'long', timeZone: 'UTC' })
const yearNumber = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', timeZone: 'UTC' })
const persianParts = new Intl.DateTimeFormat('en-US-u-ca-persian', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  timeZone: 'UTC',
})

export function persianDateParts(day: string) {
  const parts = persianParts.formatToParts(new Date(day))
  const get = (type: 'year' | 'month' | 'day') => Number(parts.find((part) => part.type === type)?.value)
  return { year: get('year'), month: get('month'), day: get('day') }
}

export const weekday = (day: string) => (new Date(day).getUTCDay() + 1) % 7
export type DateRange = Pick<BranchException, 'start' | 'end'>
export const contains = (range: DateRange, day: string) => range.start <= day && day <= range.end

export function shiftDay(day: string, offset: number) {
  const date = new Date(day)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

function firstOfMonth(day: string) {
  return shiftDay(day, 1 - Number(dayNumber.format(new Date(day))))
}

export function persianMonthAt(year: number, month: number) {
  // The Persian year always starts in March. Advance by actual calendar months.
  const march = `${year + 621}-03-24`
  let first = firstOfMonth(march)
  for (let index = 1; index < month; index++) first = firstOfMonth(shiftDay(first, 31))
  return first
}

export function persianMonth(day: string) {
  const first = firstOfMonth(day)
  // Moving 31 days from the first always lands inside the next Persian month.
  const next = firstOfMonth(shiftDay(first, 31))
  const count = (Date.parse(next) - Date.parse(first)) / 86400000
  const date = new Date(first)
  return {
    label: monthName.format(date) + ' ' + yearNumber.format(date),
    days: Array.from({ length: count }, (_, index) => shiftDay(first, index)),
    offset: weekday(first),
    previous: shiftDay(first, -1),
    next,
  }
}

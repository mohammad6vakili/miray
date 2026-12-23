import type { BranchException } from '@/lib/api'

// Instants are interpreted in Tehran only when finding "today". A branch exception is
// a civil day, represented as YYYY-MM-DD; UTC arithmetic keeps it timezone-free.
const localDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const dayNumber = new Intl.DateTimeFormat('en-US-u-ca-persian', { day: 'numeric', timeZone: 'UTC' })
const monthName = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'long', timeZone: 'UTC' })
const yearNumber = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', timeZone: 'UTC' })
export function tehranDay(now = new Date()) {
  const parts = localDate.formatToParts(now)
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)!.value).join('-')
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

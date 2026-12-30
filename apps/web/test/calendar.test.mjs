import assert from 'node:assert/strict'
import { test } from 'node:test'
import { require as loadTS } from 'tsx/cjs/api'

const { contains, persianDateParts, persianMonth, persianMonthAt, shiftDay, tehranDay, weekday } = loadTS(
  '../app/dashboard/settings/calendar.ts',
  import.meta.url,
)
const { birthDateError } = loadTS('../../../packages/contracts/index.ts', import.meta.url)

test('the birthday picker jumps directly to a Persian year and preserves civil days', () => {
  assert.equal(persianMonthAt(1403, 1), '2024-03-20')
  assert.equal(persianMonthAt(1403, 12), '2025-02-19')
  assert.deepEqual(persianDateParts('2025-03-20'), { year: 1403, month: 12, day: 30 })
  assert.equal(persianMonthAt(1370, 7), '1991-09-23')
  assert.equal(birthDateError('', '2026-12-30'), '')
  assert.equal(birthDateError('2000-02-29', '2026-12-30'), '')
  assert.ok(birthDateError('2001-02-29', '2026-12-30'))
  assert.ok(birthDateError('2026-12-31', '2026-12-30'))
})

test('a branch changes workday at Tehran midnight regardless of the device timezone', () => {
  const last = tehranDay(new Date('2026-03-20T20:29:59.999Z'))
  const first = tehranDay(new Date('2026-03-20T20:30:00.000Z'))
  assert.equal(last, '2026-03-20')
  assert.equal(first, '2026-03-21')
  assert.equal(weekday(last), 6)
  assert.equal(weekday(first), 0)
  assert.equal(shiftDay(last, 1), first)
  assert.equal(shiftDay(first, -1), last)
  assert.equal(shiftDay(first, 7), '2026-03-28')
})

test('the branch calendar displays leap Esfand, Nowruz and contiguous 29/30/31-day months', () => {
  const leap = persianMonth('2025-03-20')
  assert.equal(leap.label, 'اسفند ۱۴۰۳')
  assert.equal(leap.days.length, 30)
  assert.equal(leap.days.at(-1), '2025-03-20')
  assert.equal(leap.next, '2025-03-21')

  const first = persianMonth('2026-04-16')
  assert.equal(first.label, 'فروردین ۱۴۰۵')
  assert.equal(first.offset, 0)
  assert.equal(first.days[0], '2026-03-21')
  assert.equal(first.days.length, 31)
  assert.equal(first.next, '2026-04-21')
  const last = persianMonth(first.previous)
  assert.equal(last.label, 'اسفند ۱۴۰۴')
  assert.equal(last.days.length, 29)
  assert.equal(last.next, first.days[0])

  let month = first
  for (let index = 0; index < 24; index++) {
    const next = persianMonth(month.next)
    assert.equal(next.previous, month.days.at(-1))
    assert.equal(next.days[0], shiftDay(month.days.at(-1), 1))
    assert.equal(next.offset, (month.offset + month.days.length) % 7)
    month = next
  }
})

test('a selected date range includes both endpoints across Persian years', () => {
  const range = { start: '2026-03-20', end: '2026-03-23' }
  assert.equal(contains(range, '2026-03-19'), false)
  assert.equal(contains(range, '2026-03-20'), true)
  assert.equal(contains(range, '2026-03-21'), true)
  assert.equal(contains(range, '2026-03-23'), true)
  assert.equal(contains(range, '2026-03-24'), false)
  assert.equal(contains({ start: range.start, end: range.start }, range.start), true)
})

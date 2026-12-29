import { useState } from 'react'
import { ChevronLeft, ChevronRight, MapPin, Phone } from 'lucide-react'
import { Select } from '@/components/Controls'
import { formatBranchAddress, persianDigits, staffScheduleOn, type Branch, type StaffMember } from '@/lib/api'
import { shiftDay, weekday } from '../settings/calendar'
import { dateRange } from '../settings/ExceptionCalendar'
import { date } from '../shared'
import s from '../dashboard.module.css'
import c from './Staff.module.css'

const dayLabel = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})
const days = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']

export function workingHours(person: StaffMember, branch: Branch, day: string) {
  const { shifts, personal, branch: special } = staffScheduleOn(person, branch, day)
  if (!person.active || !branch.active) return 'غیرفعال'
  if (personal && !personal.shifts.length) return 'مرخصی'
  if (special && !special.shifts.length) return 'شعبه تعطیل است'
  if (shifts === null) return 'تعیین نشده'
  if (!shifts.length) return 'بدون شیفت'
  return shifts.map(({ start, end }) => persianDigits(start + ' تا ' + end)).join('، ')
}

export function Schedule({
  member,
  branches,
  today,
}: {
  member: StaffMember
  branches: Branch[]
  today: string
}) {
  const [offset, setOffset] = useState(0)
  const [choice, setChoice] = useState('')
  const locations = branches.filter((b) => member.branchIds.includes(b.id))
  const branch = locations.find((b) => b.id === choice) ?? locations.find((b) => b.active) ?? locations[0]
  if (!branch) return null
  const address = formatBranchAddress(branch)
  const start = shiftDay(today, offset * 7 - weekday(today))
  const end = shiftDay(start, 6)
  const specials = member.exceptions.filter((entry) => entry.end >= start && entry.start <= end)
  return (
    <section className={c.schedule}>
      {locations.length > 1 ? (
        <Select
          label="شعبه"
          value={branch.id}
          options={locations.map((b) => ({ label: b.name, value: b.id }))}
          onChange={setChoice}
        />
      ) : (
        <h3>{branch.name}</h3>
      )}
      <div className={c.week}>
        <button
          type="button"
          className={s.close}
          aria-label="هفته قبل"
          onClick={() => setOffset((n) => n - 1)}
        >
          <ChevronRight size={18} />
        </button>
        <span aria-live="polite">
          {date(start)} تا {date(end)}
        </span>
        <button
          type="button"
          className={s.close}
          aria-label="هفته بعد"
          onClick={() => setOffset((n) => n + 1)}
        >
          <ChevronLeft size={18} />
        </button>
      </div>
      {offset !== 0 && (
        <button className={s.textAction} onClick={() => setOffset(0)}>
          بازگشت به این هفته
        </button>
      )}
      <dl className={c.days}>
        {days.map((label, i) => {
          const day = shiftDay(start, i)
          return (
            <div key={day} data-today={day === today}>
              <dt>
                {label}
                <small>{day === today ? 'امروز' : dayLabel.format(new Date(day))}</small>
              </dt>
              <dd>{workingHours(member, branch, day)}</dd>
            </div>
          )
        })}
      </dl>
      {specials.map((item) => (
        <div key={item.start} className={c.special}>
          <strong>{item.shifts.length ? 'ساعت ویژه' : 'مرخصی'}</strong> {dateRange(item)}
          {item.title && <p>{item.title}</p>}
        </div>
      ))}
      {branch.active && member.active && member.hours && (
        <p className={s.subtle}>شیفت‌ها در محدودهٔ ساعت کاری شعبه نمایش داده می‌شوند.</p>
      )}
      {(address || branch.phone || branch.location) && (
        <div className={c.address}>
          {address && <p>{address}</p>}
          {branch.phone && (
            <a className={s.textAction} href={'tel:' + branch.phone}>
              <Phone size={15} />
              <bdi dir="ltr">{persianDigits(branch.phone)}</bdi>
            </a>
          )}
          {branch.location && (
            <a
              className={s.textAction}
              target="_blank"
              rel="noopener noreferrer"
              href={
                'https://www.google.com/maps/search/?api=1&query=' +
                branch.location.lat +
                ',' +
                branch.location.lng
              }
            >
              <MapPin size={16} />
              مسیریابی
            </a>
          )}
        </div>
      )}
    </section>
  )
}

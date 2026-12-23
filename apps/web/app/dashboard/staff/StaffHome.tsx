import Link from 'next/link'
import { CalendarDays, ChevronLeft, UsersRound } from 'lucide-react'
import { staffRoleLabels, staffKindLabels, type Salon } from '@/lib/api'
import { Avatar } from '../account/Avatar'
import { date, Loading, Notice, PageTitle } from '../shared'
import { dateRange } from '../settings/ExceptionCalendar'
import { useStaff, useToday } from './useStaff'
import { Schedule } from './Schedule'
import s from '../dashboard.module.css'
import c from './Staff.module.css'

export function StaffHome({ salon, membership }: { salon: Salon; membership: NonNullable<Salon['staff']> }) {
  const { roster, error, reload } = useStaff(salon)
  const today = useToday()
  const member = roster?.members.find((m) => m.id === membership.id)
  const upcoming = member?.exceptions.filter((e) => e.end >= today).slice(0, 3) ?? []
  return (
    <>
      <PageTitle title="برنامهٔ من" description={salon.name + ' · ' + date(today)} />
      {error || (roster && !member) ? (
        <Notice kind="error">
          برنامه در دسترس نیست.{' '}
          <button className={s.textAction} onClick={reload}>
            تلاش دوباره
          </button>
        </Notice>
      ) : !member || !roster ? (
        <Loading />
      ) : (
        <div className={c.myGrid}>
          <div className={s.stack}>
            <section className={s.panel + ' ' + c.myCard}>
              <div className={c.identity}>
                <Avatar user={member} size={56} />
                <div>
                  <h2>{member.name}</h2>
                  <p>{member.specialty || staffKindLabels[member.kind]}</p>
                </div>
              </div>
              <div className={s.between}>
                <span>دسترسی من</span>
                <span className={s.badge}>{staffRoleLabels[member.role]}</span>
              </div>
              {member.role !== 'member' && (
                <Link className={s.secondary} href="/dashboard/staff">
                  <UsersRound size={17} /> برنامهٔ همکاران <ChevronLeft size={16} />
                </Link>
              )}
            </section>
            {upcoming.length > 0 && (
              <section className={s.panel + ' ' + s.stack}>
                <h2>تغییرات برنامه</h2>
                {upcoming.map((item) => (
                  <div key={item.start}>
                    <strong>{item.shifts.length ? 'ساعت ویژه' : 'مرخصی'}</strong>
                    <p>{dateRange(item)}</p>
                  </div>
                ))}
              </section>
            )}
          </div>
          <section className={s.panel}>
            <h2 className={s.sectionHead}>
              <CalendarDays size={20} /> برنامهٔ هفتگی
            </h2>
            <Schedule member={member} branches={roster.branches} today={today} />
          </section>
        </div>
      )}
    </>
  )
}

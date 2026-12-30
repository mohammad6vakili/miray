import Link from 'next/link'
import { CalendarDays, ChevronLeft, UsersRound } from 'lucide-react'
import { staffRoleLabels, staffKindLabels, type Salon } from '@/lib/api'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import { Avatar } from '../account/Avatar'
import { date, Notice, PageTitle } from '../shared'
import { dateRange } from '../settings/ExceptionCalendar'
import { useStaff, useToday } from './useStaff'
import { Schedule } from './Schedule'
import s from '../dashboard.module.css'
import c from './Staff.module.css'

function ScheduleSkeleton({ showTeam }: { showTeam: boolean }) {
  return (
    <SkeletonGroup className={c.myGrid} label="در حال دریافت برنامهٔ کاری">
      <section className={s.panel + ' ' + c.myCard}>
        <div className={c.identity}>
          <Skeleton width={56} height={56} radius="50%" />
          <div className={s.grow}>
            <div>
              <Skeleton width={108} height={16} />
            </div>
            <Skeleton width={80} />
          </div>
        </div>
        <div className={s.between}>
          <span>دسترسی من</span>
          <Skeleton width={70} height={29} radius={24} />
        </div>
        {showTeam && <Skeleton height="var(--control-height)" radius="var(--control-radius)" />}
      </section>
      <section className={s.panel}>
        <h2 className={s.sectionHead}>
          <CalendarDays size={20} /> برنامهٔ هفتگی
        </h2>
        <div className={c.schedule}>
          <h3 aria-hidden>
            <Skeleton width={104} />
          </h3>
          <div className={c.week}>
            <span className={s.close}>
              <Skeleton height="100%" radius="50%" />
            </span>
            <Skeleton width="44%" height={13} />
            <span className={s.close}>
              <Skeleton height="100%" radius="50%" />
            </span>
          </div>
          <div className={c.days}>
            {Array.from({ length: 7 }, (_, index) => (
              <div key={index}>
                <span>
                  <Skeleton width={72} />
                </span>
                <Skeleton width="36%" />
              </div>
            ))}
          </div>
        </div>
      </section>
    </SkeletonGroup>
  )
}

export function StaffHome({
  salon,
  membership,
  personalOnly = false,
}: {
  salon: Salon
  membership: NonNullable<Salon['staff']>
  personalOnly?: boolean
}) {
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
        <ScheduleSkeleton showTeam={!personalOnly && membership.role !== 'member'} />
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
              {!personalOnly && member.role !== 'member' && (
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

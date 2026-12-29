import { Brand } from '@/components/Brand'
import { MenuSkeleton, RowsSkeleton } from '@/components/PanelSkeleton'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import p from '@/components/PanelSkeleton.module.css'
import s from './admin.module.css'

function RecordsSkeleton() {
  return (
    <div className={s.panel}>
      <div className={s.panelTitle}>
        <Skeleton width="40%" height={17} />
        <Skeleton width="21%" height={12} />
      </div>
      <RowsSkeleton />
    </div>
  )
}

export function AdminSkeleton({ overview = true }: { overview?: boolean }) {
  return (
    <SkeletonGroup className={s.shell} label="در حال دریافت اطلاعات مدیریت">
      <div className={s.aside} aria-hidden>
        <div className={s.brand}>
          <div className={s.menuButton}>
            <Skeleton width={38} height={38} radius={10} />
          </div>
          <div>
            <Brand />
          </div>
          <span>مدیریت</span>
        </div>
        <MenuSkeleton className={s.nav} />
        <div className={s.account + ' ' + p.adminAccount}>
          {[95, 75].map((width) => (
            <div key={width}>
              <Skeleton width={20} height={20} radius="50%" />
              <Skeleton width={width} />
            </div>
          ))}
        </div>
      </div>
      <main className={s.main}>
        <div className={s.title + ' ' + p.adminTitle}>
          <Skeleton width={146} height={24} />
          <Skeleton width={38} height={38} radius={10} />
        </div>
        {overview && (
          <div className={s.metrics}>
            {[68, 82, 54].map((width) => (
              <div key={width} className={s.metric}>
                <Skeleton width={38} height={38} radius={12} />
                <div className={p.metricText}>
                  <Skeleton width={width} height={12} />
                  <Skeleton width={42} height={21} />
                </div>
              </div>
            ))}
          </div>
        )}
        <div className={overview ? s.overview : undefined}>
          <RecordsSkeleton />
          {overview && <RecordsSkeleton />}
        </div>
      </main>
    </SkeletonGroup>
  )
}

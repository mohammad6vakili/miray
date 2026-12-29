import { Brand } from '@/components/Brand'
import { MenuSkeleton, RowsSkeleton } from '@/components/PanelSkeleton'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import p from '@/components/PanelSkeleton.module.css'
import f from './AppFrame.module.css'
import s from './dashboard.module.css'
import h from './Home.module.css'
import c from './new/Onboarding.module.css'
import b from './subscription/Subscription.module.css'

function SetupSkeleton() {
  return (
    <SkeletonGroup className={c.wizard} label="در حال آماده‌سازی فرم سالن">
      <div className={c.card}>
        <div className={c.sidebar}>
          <Skeleton className={p.wizardImage} radius={0} />
          <div className={c.progress}>
            {[1, 2, 3].map((step) => (
              <Skeleton key={step} width="72%" height={30} radius={12} />
            ))}
          </div>
        </div>
        <div className={c.form}>
          <Skeleton width="44%" height={24} />
          <Skeleton width="80%" />
          {[44, 24, 38].map((width) => (
            <div key={width} className={s.field}>
              <Skeleton width={width + '%'} />
              <Skeleton height={44} radius={12} />
            </div>
          ))}
          <div className={c.actions}>
            <Skeleton className={p.setupAction} width={152} height={46} radius={12} />
          </div>
        </div>
      </div>
    </SkeletonGroup>
  )
}

export function DashboardContentSkeleton({ path }: { path: string }) {
  if (path === '/dashboard/new') return <SetupSkeleton />
  const home = path === '/dashboard'
  const plans = path === '/dashboard/subscription'
  return (
    <SkeletonGroup className={h.home}>
      <div className={s.between + ' ' + p.pageTitle}>
        <Skeleton width="min(52%, 210px)" height={24} />
        <Skeleton width="min(32%, 122px)" height={home ? 14 : 38} radius={10} />
      </div>
      {home && (
        <>
          <Skeleton className={p.banner} height="clamp(192px, 24cqw, 274px)" radius={22} />
          <Skeleton className={p.wallet} height={82} radius={18} />
        </>
      )}
      {plans && (
        <div className={s.between}>
          <Skeleton width="22%" />
          <Skeleton width="min(65%, 340px)" height={44} radius={14} />
        </div>
      )}
      {home || plans ? (
        <div className={home ? h.cards : b.plans}>
          {[52, 64, 46].map((width, index) => (
            <div key={width} className={[s.panel, s.stack, home && index === 0 ? h.info : ''].join(' ')}>
              <div className={s.row}>
                <Skeleton width={40} height={40} radius={12} />
                <Skeleton width={width + '%'} height={17} />
              </div>
              {plans && <Skeleton width="65%" height={26} />}
              <Skeleton />
              <Skeleton width="78%" />
              <Skeleton height={plans ? 44 : 16} radius={10} />
            </div>
          ))}
        </div>
      ) : (
        <div className={s.panel}>
          <div className={s.sectionHead}>
            <Skeleton width="40%" height={20} />
          </div>
          <RowsSkeleton />
        </div>
      )}
    </SkeletonGroup>
  )
}

export function DashboardSkeleton({ path }: { path: string }) {
  const setup = path === '/dashboard/new'
  return (
    <div className={s.shell + ' ' + f.frame} data-standalone={setup}>
      {!setup && (
        <div className={f.sidebar} aria-hidden>
          <div className={f.brand}>
            <Brand />
          </div>
          <MenuSkeleton className={f.nav} />
          <div className={f.salonFooter}>
            <Skeleton width="80%" height={44} radius={12} />
          </div>
          <div className={f.mobileNav + ' ' + p.mobileItems}>
            {[1, 2, 3, 4, 5].map((tab) => (
              <div key={tab}>
                <Skeleton width={22} height={22} />
                <Skeleton width={32} height={10} />
              </div>
            ))}
          </div>
        </div>
      )}
      <header className={f.toolbar} aria-hidden>
        <div className={f.toolbarInner}>
          {setup ? (
            <>
              <div className={f.logo}>
                <Brand />
              </div>
              <Skeleton width={104} height={14} />
            </>
          ) : (
            <>
              <div className={f.wallet}>
                <Skeleton width={38} height={38} radius={12} />
                <Skeleton width={82} height={16} />
              </div>
              <Skeleton className={p.plan} width={108} height={38} radius={12} />
              <Skeleton width={88} height={38} radius={12} />
              <Skeleton width={38} height={38} radius="50%" />
            </>
          )}
        </div>
      </header>
      <main className={f.main}>
        <DashboardContentSkeleton path={path} />
      </main>
    </div>
  )
}

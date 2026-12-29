'use client'

import { usePathname, useRouter } from 'next/navigation'
import { startTransition, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { MobileSheets } from '@/components/Modal'
import { PanelLoading } from '@/components/PanelLoading'
import { api, ApiError, canCreateSalon, onSessionChange, type Session, type Salon } from '@/lib/api'
import { dashboardSalon, planDestination, setupDestination, type PlanChoice } from '@/lib/salon-routes'
import { Dashboard, errorMessage, Notice, usePeriodEnd } from './shared'
import { SmsProvider } from './sms/Balance'
import { WalletBalanceProvider } from './wallet/Balance'
import { AppFrame } from './AppFrame'
import { RouteProgress } from './RouteProgress'
import s from './dashboard.module.css'

const storageKey = 'miray:salon'

function remember(id: string) {
  try {
    localStorage.setItem(storageKey, id)
  } catch {
    /* Switching still works in memory. */
  }
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <RouteProgress />
      </Suspense>
      <DashboardContent>{children}</DashboardContent>
    </>
  )
}

function DashboardContent({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [salonId, setSalonId] = useState('')
  const [error, setError] = useState('')
  const router = useRouter()
  const path = usePathname()
  const pending = useRef(0)
  const setupRedirect = useRef<string | null>(null)

  const refresh = useCallback(async () => {
    const current = ++pending.current
    let next: Session
    try {
      next = await api<Session>('/me')
    } catch (err) {
      if (pending.current !== current) return
      if (err instanceof ApiError && [401, 403, 404].includes(err.status)) {
        setSession(null)
        setSalonId('')
        // An explicit refresh (for example the domain status button) can also lose tenant access.
        if (err.status !== 401) setError(err.message)
      }
      throw err
    }
    if (pending.current !== current) return
    let restored = ''
    try {
      restored = localStorage.getItem(storageKey) || ''
    } catch {
      /* Storage is optional. */
    }
    const currentPath = window.location.pathname
    setSalonId((previous) => dashboardSalon(next, currentPath, previous || restored)?.id ?? '')
    setError('')
    setSession(next)
  }, [])

  useEffect(() => {
    const update = () => {
      refresh().catch((err) => setError(errorMessage(err)))
    }
    update()
    const unsubscribe = onSessionChange(() => {
      setSession(null)
      setSalonId('')
      update()
    })
    window.addEventListener('focus', update)
    return () => {
      pending.current++
      unsubscribe()
      window.removeEventListener('focus', update)
    }
  }, [refresh, path])

  const salon = session ? (dashboardSalon(session, path, salonId) ?? null) : null
  const canCreate = !!session && canCreateSalon(session)
  const canSwitch = !!session && !session.tenantId && session.salons.length > 1
  // A prepaid successor takes effect on the server even if this tab stays open.
  usePeriodEnd(salon?.expiresAt, () => refresh().catch((err) => setError(errorMessage(err))))

  const admin = session?.user.isAdmin
  const adminRedirect = admin && path !== '/dashboard/account'
  const needsSetup =
    canCreate &&
    path !== '/dashboard/new' &&
    path !== '/dashboard/account' &&
    (!salon || path === '/dashboard/subscription')
  const restricted =
    !!salon?.staff &&
    path !== '/dashboard' &&
    path !== '/dashboard/account' &&
    path !== '/dashboard/new' &&
    !(path === '/dashboard/staff' && salon.staff.role !== 'member')
  const blockedSetup = !!session && !canCreate && path === '/dashboard/new'
  useEffect(() => {
    if (!blockedSetup) setupRedirect.current = null
    if (adminRedirect) router.replace('/admin')
    else if (needsSetup) router.replace('/dashboard/new' + window.location.search)
    else if (blockedSetup)
      router.replace(
        setupRedirect.current ??
          planDestination(session, new URLSearchParams(window.location.search)) ??
          '/dashboard',
      )
    else if (restricted) router.replace('/dashboard')
  }, [session, adminRedirect, needsSetup, blockedSetup, restricted, router])

  if (!session || adminRedirect || needsSetup || blockedSetup || restricted) {
    if (!error) return <PanelLoading />

    return (
      <main className={s.shell}>
        <div className={s.center}>
          <div className={s.stack}>
            <Notice kind="error">{error}</Notice>
            <button className={s.secondary} onClick={() => window.location.reload()}>
              تلاش دوباره
            </button>
            <a className={s.textAction} href="/login">
              بازگشت به ورود
            </a>
          </div>
        </div>
      </main>
    )
  }

  const saveSalon = (next: Salon) => {
    pending.current++
    setSession((prev) =>
      !prev
        ? prev
        : {
            ...prev,
            salons: prev.salons.some((x) => x.id === next.id)
              ? prev.salons.map((x) => (x.id === next.id ? { ...x, ...next } : x))
              : [next, ...prev.salons.filter((s) => s.staff)],
          },
    )
    setSalonId(next.id)
    remember(next.id)
  }
  const saveName = (name: string) => {
    pending.current++
    setSession((prev) => (prev ? { ...prev, user: { ...prev.user, name } } : prev))
  }

  function finishSetup(next: Salon, ownerName: string, choice: PlanChoice | null) {
    // Saving the owner redirects away from /new, even if the user skipped a preselected plan.
    setupRedirect.current = setupDestination(choice)
    saveName(ownerName)
    saveSalon(next)
  }

  function selectSalon(id: string) {
    remember(id)
    startTransition(() => {
      setSalonId(id)
      router.push('/dashboard')
    })
  }

  return (
    <Dashboard.Provider
      value={{ ...session, salon, canCreate, canSwitch, saveSalon, saveName, finishSetup, refresh }}
    >
      <SmsProvider
        key={[session.user.id, salon?.id, salon?.staff?.id, salon?.staff?.role].join('/')}
        salon={salon?.staff ? null : salon}
      >
        <WalletBalanceProvider>
          <MobileSheets.Provider value={true}>
            <AppFrame selectSalon={selectSalon}>{children}</AppFrame>
          </MobileSheets.Provider>
        </WalletBalanceProvider>
      </SmsProvider>
    </Dashboard.Provider>
  )
}

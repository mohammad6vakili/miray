'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { MobileSheets } from '@/components/Modal'
import { PanelLoading } from '@/components/PanelLoading'
import {
  api,
  ApiError,
  canCreateSalon,
  onSessionChange,
  type AuthState,
  type Salon,
  type SalonCreated,
} from '@/lib/api'
import {
  dashboardRedirect,
  dashboardSalon,
  loginDestination,
  personalView,
  setupDestination,
  type PlanChoice,
} from '@/lib/salon-routes'
import { PortalFrame } from './PortalFrame'
import { Dashboard, errorMessage, Notice, usePeriodEnd } from './shared'
import { SmsProvider } from './sms/Balance'
import { WalletBalanceProvider } from './wallet/Balance'
import { AppFrame, RegistrationFrame } from './AppFrame'
import { DashboardSkeleton } from './DashboardSkeleton'
import { RouteProgress } from './RouteProgress'
import s from './dashboard.module.css'

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const path = usePathname()
  return (
    <>
      <Suspense fallback={null}>
        <RouteProgress />
      </Suspense>
      <Suspense fallback={<DashboardSkeleton path={path} />}>
        <DashboardContent>{children}</DashboardContent>
      </Suspense>
    </>
  )
}

function DashboardContent({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState | null>(null)
  const session = state && 'user' in state ? state : null
  const registration = state && 'needsSalon' in state ? state : null
  const [launching, setLaunching] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const path = usePathname()
  const query = useSearchParams()
  const setup = path === '/dashboard/new'
  const pending = useRef(0)

  const refresh = useCallback(async () => {
    const current = ++pending.current
    let next: AuthState
    try {
      next = await api<AuthState>(setup ? '/auth/setup' : '/me')
    } catch (err) {
      if (pending.current !== current) return
      if (err instanceof ApiError && [401, 403, 404].includes(err.status)) {
        setState(null)
        // An explicit refresh (for example the domain status button) can also lose tenant access.
        if (err.status !== 401) setError(err.message)
      }
      throw err
    }
    if (pending.current !== current) return
    setError('')
    setState(next)
  }, [setup])

  useEffect(() => {
    const update = () => {
      refresh().catch((err) => setError(errorMessage(err)))
    }
    update()
    const unsubscribe = onSessionChange(() => {
      setState(null)
      update()
    })
    window.addEventListener('focus', update)
    return () => {
      pending.current++
      unsubscribe()
      window.removeEventListener('focus', update)
    }
  }, [refresh, path])

  const salon = session ? (dashboardSalon(session) ?? null) : null
  const canCreate = !!session && canCreateSalon(session)
  // A prepaid successor takes effect on the server even if this tab stays open.
  usePeriodEnd(salon?.expiresAt, () => refresh().catch((err) => setError(errorMessage(err))))

  const view = session && personalView(session, path, query)
  const destination = session && dashboardRedirect(session, path, query)
  useEffect(() => {
    if (destination && !launching) {
      router.replace(destination === '/dashboard/new' ? destination + window.location.search : destination)
    }
  }, [destination, launching, router])

  if (launching) return <PanelLoading title="در حال انتقال به آدرس سالن شما…" />

  if (registration && path === '/dashboard/new') {
    return (
      <Dashboard.Provider value={{ ...registration, refresh, finishSetup }}>
        <MobileSheets.Provider value={true}>
          <RegistrationFrame key={registration.phone}>{children}</RegistrationFrame>
        </MobileSheets.Provider>
      </Dashboard.Provider>
    )
  }

  if (!session || destination) {
    if (!error) return state ? <PanelLoading /> : <DashboardSkeleton path={path} />

    return (
      <main className={s.shell}>
        <div className={s.center}>
          <div className={s.stack}>
            <Notice kind="error">{error}</Notice>
            <button className={s.secondary} onClick={() => window.location.reload()}>
              تلاش دوباره
            </button>
            <a className={s.textAction} href={loginDestination(path, query.size ? '?' + query : '')}>
              بازگشت به ورود
            </a>
          </div>
        </div>
      </main>
    )
  }

  const saveSalon = (next: Salon) => {
    pending.current++
    setState((prev) =>
      !prev || 'needsSalon' in prev
        ? prev
        : {
            ...prev,
            salons: prev.salons.map((current) =>
              current.id === next.id ? { ...current, ...next } : current,
            ),
          },
    )
  }
  const saveName = (name: string) => {
    pending.current++
    setState((prev) => (prev && 'user' in prev ? { ...prev, user: { ...prev.user, name } } : prev))
  }

  function finishSetup(next: SalonCreated, choice: PlanChoice | null) {
    pending.current++
    setLaunching(true)
    const target = new URL('/launch', next.launch.origin)
    target.search = new URL(setupDestination(choice), location.origin).search
    target.hash = next.launch.token
    window.location.replace(target)
  }

  return (
    <Dashboard.Provider
      value={{
        ...session,
        salon,
        canCreate,
        view: view ?? undefined,
        saveSalon,
        saveName,
        finishSetup,
        refresh,
      }}
    >
      <MobileSheets.Provider value={true}>
        {canCreate ? (
          <RegistrationFrame key={session.user.id}>{children}</RegistrationFrame>
        ) : view ? (
          <PortalFrame>{children}</PortalFrame>
        ) : (
          <SmsProvider
            key={[session.user.id, salon?.id, salon?.staff?.id, salon?.staff?.role].join('/')}
            salon={salon?.staff ? null : salon}
          >
            <WalletBalanceProvider>
              <AppFrame>{children}</AppFrame>
            </WalletBalanceProvider>
          </SmsProvider>
        )}
      </MobileSheets.Provider>
    </Dashboard.Provider>
  )
}

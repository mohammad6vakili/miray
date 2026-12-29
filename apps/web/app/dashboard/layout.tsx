'use client'

import { usePathname, useRouter } from 'next/navigation'
import { startTransition, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { MobileSheets } from '@/components/Modal'
import { PanelLoading } from '@/components/PanelLoading'
import { api, ApiError, canCreateSalon, onSessionChange, type AuthState, type Salon } from '@/lib/api'
import {
  dashboardSalon,
  planDestination,
  setupDestination,
  signInDestination,
  type PlanChoice,
} from '@/lib/salon-routes'
import { Dashboard, errorMessage, Notice, usePeriodEnd } from './shared'
import { SmsProvider } from './sms/Balance'
import { WalletBalanceProvider } from './wallet/Balance'
import { AppFrame, RegistrationFrame } from './AppFrame'
import { DashboardSkeleton } from './DashboardSkeleton'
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
  const [state, setState] = useState<AuthState | null>(null)
  const session = state && 'user' in state ? state : null
  const registration = state && 'needsSalon' in state ? state : null
  const [salonId, setSalonId] = useState('')
  const [error, setError] = useState('')
  const router = useRouter()
  const path = usePathname()
  const pending = useRef(0)
  const setupRedirect = useRef<string | null>(null)

  const refresh = useCallback(async () => {
    const current = ++pending.current
    let next: AuthState
    try {
      next = await api<AuthState>('/me')
    } catch (err) {
      if (pending.current !== current) return
      if (err instanceof ApiError && [401, 403, 404].includes(err.status)) {
        setState(null)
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
    setSalonId((previous) =>
      'needsSalon' in next ? '' : (dashboardSalon(next, currentPath, previous || restored)?.id ?? ''),
    )
    setError('')
    setState(next)
  }, [])

  useEffect(() => {
    const update = () => {
      refresh().catch((err) => setError(errorMessage(err)))
    }
    update()
    const unsubscribe = onSessionChange(() => {
      setState(null)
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
  const personal = path === '/dashboard/account' || path === '/dashboard/account/wallet'
  const needsSetup =
    canCreate && path !== '/dashboard/new' && !personal && (!salon || path === '/dashboard/subscription')
  const restricted =
    !!salon?.staff &&
    path !== '/dashboard' &&
    !personal &&
    path !== '/dashboard/new' &&
    !(path === '/dashboard/staff' && salon.staff.role !== 'member')
  const blockedSetup = !!session && !canCreate && path === '/dashboard/new'
  useEffect(() => {
    if (!blockedSetup) setupRedirect.current = null
    if (registration && path !== '/dashboard/new')
      router.replace(signInDestination(registration, new URLSearchParams(window.location.search), true))
    else if (adminRedirect) router.replace('/admin')
    else if (needsSetup) router.replace('/dashboard/new' + window.location.search)
    else if (blockedSetup)
      router.replace(
        setupRedirect.current ??
          planDestination(session, new URLSearchParams(window.location.search)) ??
          '/dashboard',
      )
    else if (restricted) router.replace('/dashboard')
  }, [registration, path, session, adminRedirect, needsSetup, blockedSetup, restricted, router])

  if (registration && path === '/dashboard/new') {
    return (
      <Dashboard.Provider value={{ ...registration, refresh, finishSetup }}>
        <MobileSheets.Provider value={true}>
          <RegistrationFrame key={registration.phone}>{children}</RegistrationFrame>
        </MobileSheets.Provider>
      </Dashboard.Provider>
    )
  }

  if (!session || adminRedirect || needsSetup || blockedSetup || restricted) {
    if (!error) return state ? <PanelLoading /> : <DashboardSkeleton path={path} />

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
    setState((prev) =>
      !prev || 'needsSalon' in prev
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
    setState((prev) => (prev && 'user' in prev ? { ...prev, user: { ...prev.user, name } } : prev))
  }

  function finishSetup(next: Salon, ownerName: string, choice: PlanChoice | null) {
    if (registration) {
      // The server has replaced the setup-only cookie. Load the new account
      // before rendering any dashboard or subscription content.
      pending.current++
      remember(next.id)
      window.location.replace(setupDestination(choice))
      return
    }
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

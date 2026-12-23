'use client'

import { usePathname, useRouter } from 'next/navigation'
import { startTransition, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { MobileSheets } from '@/components/Modal'
import { PanelLoading } from '@/components/PanelLoading'
import { api, ApiError, onSessionChange, type Session, type Salon } from '@/lib/api'
import { Dashboard, errorMessage, Notice, usePeriodEnd } from './shared'
import { SmsProvider } from './sms/Balance'
import { AppFrame } from './AppFrame'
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
  const [session, setSession] = useState<Session | null>(null)
  const [salonId, setSalonId] = useState('')
  const [error, setError] = useState('')
  const router = useRouter()
  const path = usePathname()
  const pending = useRef(0)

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
    // A second tab may have switched salons while the customer was at the gateway.
    const url = new URL(window.location.href)
    const subscription = url.pathname === '/dashboard/subscription'
    const returning =
      subscription && url.searchParams.has('checkoutId') ? url.searchParams.get('salonId') : null
    const paidSalon = next.salons.find((s) => !s.staff && s.id === returning)
    // An owner can also work in another salon. A pricing link should open
    // an owned workspace even when the last visit was as a team member.
    const selectingPlan = subscription && url.searchParams.has('plan')
    setSalonId((previous) => {
      if (next.tenantId) return next.tenantId
      if (paidSalon) return paidSalon.id
      const selected = previous || restored
      if (selectingPlan && !next.salons.some((s) => s.id === selected && !s.staff))
        return next.salons.find((s) => !s.staff)?.id ?? selected
      return selected
    })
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

  const salon = session?.salons.find((x) => x.id === salonId) || session?.salons[0] || null
  // A prepaid successor takes effect on the server even if this tab stays open.
  usePeriodEnd(salon?.expiresAt, () => refresh().catch((err) => setError(errorMessage(err))))

  const admin = session?.user.isAdmin
  const adminRedirect = admin && path !== '/dashboard/account'
  const needsSetup =
    !!session && !admin && !salon && path !== '/dashboard/new' && path !== '/dashboard/account'
  const restricted =
    !!salon?.staff &&
    path !== '/dashboard' &&
    path !== '/dashboard/account' &&
    path !== '/dashboard/new' &&
    !(path === '/dashboard/staff' && salon.staff.role !== 'member')
  const onTenantNew = !!session?.tenantId && path === '/dashboard/new'
  useEffect(() => {
    if (adminRedirect) router.replace('/admin')
    else if (needsSetup) router.replace('/dashboard/new' + window.location.search)
    else if (onTenantNew || restricted) router.replace('/dashboard')
  }, [adminRedirect, needsSetup, onTenantNew, restricted, router])

  if (!session || adminRedirect || needsSetup || onTenantNew || restricted) {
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
              : [...prev.salons, next],
          },
    )
    setSalonId(next.id)
    remember(next.id)
  }
  const saveName = (name: string) => {
    pending.current++
    setSession((prev) => (prev ? { ...prev, user: { ...prev.user, name } } : prev))
  }

  function selectSalon(id: string) {
    remember(id)
    startTransition(() => {
      setSalonId(id)
      router.push('/dashboard')
    })
  }

  return (
    <Dashboard.Provider value={{ ...session, salon, saveSalon, saveName, refresh }}>
      <SmsProvider
        key={[session.user.id, salon?.id, salon?.staff?.id, salon?.staff?.role].join('/')}
        salon={salon?.staff ? null : salon}
      >
        <MobileSheets.Provider value={true}>
          <AppFrame selectSalon={selectSalon}>{children}</AppFrame>
        </MobileSheets.Provider>
      </SmsProvider>
    </Dashboard.Provider>
  )
}

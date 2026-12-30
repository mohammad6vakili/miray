'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { api, onSessionChange, type Period, type Plan, type Session } from '@/lib/api'

type SiteRole = 'guest' | 'admin' | 'pending'

const SiteRoleContext = createContext<SiteRole>('guest')

export function SiteSession({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const [role, setRole] = useState<SiteRole>(signedIn ? 'pending' : 'guest')
  useEffect(() => {
    let active: AbortController | undefined
    function refresh() {
      active?.abort()
      const controller = new AbortController()
      active = controller
      setRole('pending')
      api<Session>('/me', 'GET', undefined, controller.signal)
        .then((session) => {
          if (!controller.signal.aborted) setRole(session.user.isAdmin ? 'admin' : 'guest')
        })
        .catch(() => {
          if (!controller.signal.aborted) setRole('guest')
        })
    }
    if (signedIn) refresh()
    else setRole('guest')
    const unsubscribe = onSessionChange(refresh)
    return () => {
      unsubscribe()
      active?.abort()
    }
  }, [signedIn])
  return <SiteRoleContext.Provider value={role}>{children}</SiteRoleContext.Provider>
}

export function useSiteRole() {
  return useContext(SiteRoleContext)
}

export function usePlanLink() {
  return (plan: Plan, months: Period) => '/register?plan=' + plan + '&months=' + months
}

export function SiteEntry({ setup = false, className = 'btn' }: { setup?: boolean; className?: string }) {
  const role = useSiteRole()
  if (role === 'pending' || (setup && role === 'admin')) return null
  const href = role === 'admin' ? '/admin' : '/register'
  const label = role === 'admin' ? 'مدیریت میرای' : setup ? 'ساخت حساب' : 'شروع رایگان'
  return (
    <Link className={className} href={href}>
      {label} <ArrowLeft size={setup ? 16 : 18} aria-hidden />
    </Link>
  )
}

export function SalonActions({
  children,
  adminFallback = null,
  ownerOnly = true,
}: {
  children: ReactNode
  adminFallback?: ReactNode
  ownerOnly?: boolean
}) {
  const role = useSiteRole()
  if (!ownerOnly) return children
  if (role === 'admin') return adminFallback
  return role === 'pending' ? null : children
}

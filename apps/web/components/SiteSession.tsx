'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import {
  api,
  canCreateSalon,
  ownedSalon,
  onSessionChange,
  type Period,
  type Plan,
  type AuthState,
} from '@/lib/api'

type SiteRole = 'guest' | 'owner' | 'creator' | 'staff' | 'admin' | 'pending'

function siteRole(session: AuthState): SiteRole {
  if ('needsSalon' in session) return 'creator'
  if (session.user.isAdmin) return 'admin'
  if (ownedSalon(session)) return 'owner'
  return canCreateSalon(session) ? 'creator' : 'staff'
}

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
      api<AuthState>('/me', 'GET', undefined, controller.signal)
        .then((session) => {
          if (!controller.signal.aborted) setRole(siteRole(session))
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
  const role = useSiteRole()
  const page =
    role === 'owner' ? '/dashboard/subscription' : role === 'creator' ? '/dashboard/new' : '/register'
  return (plan: Plan, months: Period) => page + '?plan=' + plan + '&months=' + months
}

export function SiteEntry({ setup = false, className = 'btn' }: { setup?: boolean; className?: string }) {
  const role = useSiteRole()
  if (role === 'pending' || (setup && (role === 'admin' || role === 'staff'))) return null
  const panel = ['/dashboard', 'ورود به پنل']
  const [href, label] = {
    guest: ['/register', setup ? 'ساخت حساب' : 'شروع رایگان'],
    creator: setup ? ['/dashboard/new', 'ساخت سالن'] : panel,
    owner: panel,
    staff: panel,
    admin: ['/admin', 'مدیریت میرای'],
  }[role]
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
  return role === 'pending' || role === 'staff' ? null : children
}

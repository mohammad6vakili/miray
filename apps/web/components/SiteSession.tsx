'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { api, onSessionChange, type Session } from '@/lib/api'

type SiteRole = 'guest' | 'owner' | 'admin' | 'pending'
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
        .then(({ user }) => {
          if (!controller.signal.aborted) setRole(user.isAdmin ? 'admin' : 'owner')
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

export function SiteEntry() {
  const role = useSiteRole()
  if (role === 'pending') return null
  const [href, label] = {
    guest: ['/register', 'شروع رایگان'],
    owner: ['/dashboard', 'ورود به پنل'],
    admin: ['/admin', 'مدیریت میرای'],
  }[role]
  return (
    <Link className="btn" href={href}>
      {label} <ArrowLeft size={18} aria-hidden />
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

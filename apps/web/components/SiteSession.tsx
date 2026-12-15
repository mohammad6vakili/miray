'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type Session } from '@/lib/api'

type SiteRole = 'guest' | 'owner' | 'admin' | 'pending'
const SiteRoleContext = createContext<SiteRole>('guest')

export function SiteSession({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const [role, setRole] = useState<SiteRole>('pending')
  useEffect(() => {
    if (!signedIn) return
    const controller = new AbortController()
    api<Session>('/me', 'GET', undefined, controller.signal)
      .then(({ user }) => setRole(user.isAdmin ? 'admin' : 'owner'))
      .catch(() => {
        if (!controller.signal.aborted) setRole('guest')
      })
    return () => controller.abort()
  }, [signedIn])
  return <SiteRoleContext.Provider value={signedIn ? role : 'guest'}>{children}</SiteRoleContext.Provider>
}

export function useSiteRole() {
  return useContext(SiteRoleContext)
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

import { canCreateSalon, ownedSalon, periods, plans, type Session } from '../../../packages/contracts'

const ownerPages = new Set([
  '/dashboard/new',
  '/dashboard/settings',
  '/dashboard/domain',
  '/dashboard/subscription',
  '/dashboard/sms',
  '/dashboard/wallet',
])

// An employee can own a separate salon. Billing and settings, including
// payment returns, must never pick a staff membership from browser storage.
export function dashboardSalon(session: Session, path: string, selectedId: string) {
  if (session.tenantId) return session.salons.find((s) => s.id === session.tenantId)
  const owner = ownedSalon(session)
  if (owner && ownerPages.has(path)) return owner
  return session.salons.find((s) => s.id === selectedId) ?? owner ?? session.salons[0]
}

export function planDestination(session: Session, query: URLSearchParams) {
  const plan = plans.find((p) => p.id === query.get('plan'))
  if (!plan) return null
  const months = periods.find((m) => String(m) === query.get('months')) ?? periods[0]
  const selection = '?plan=' + plan.id + '&months=' + months
  if (ownedSalon(session)) return '/dashboard/subscription' + selection
  return canCreateSalon(session) ? '/dashboard/new' + selection : '/dashboard'
}

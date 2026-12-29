import {
  canCreateSalon,
  ownedSalon,
  periods,
  plans,
  type AuthState,
  type Period,
  type Plan,
  type Session,
} from '../../../packages/contracts'

const ownerPages = new Set([
  '/dashboard/new',
  '/dashboard/settings',
  '/dashboard/branches',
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

export type PlanChoice = { plan: Plan; months: Period }

type Query = Pick<URLSearchParams, 'get'>

export function planChoice(query: Query): PlanChoice | null {
  const plan = plans.find((p) => p.id === query.get('plan'))
  if (!plan) return null
  const months = periods.find((m) => String(m) === query.get('months')) ?? periods[0]
  return { plan: plan.id, months }
}

function planQuery({ plan, months }: PlanChoice) {
  return '?plan=' + plan + '&months=' + months
}

export function planDestination(session: Session, query: Query) {
  const choice = planChoice(query)
  if (!choice) return null
  if (ownedSalon(session)) return '/dashboard/subscription' + planQuery(choice)
  return canCreateSalon(session) ? '/dashboard/new' + planQuery(choice) : '/dashboard'
}

export function signInDestination(state: AuthState, query: Query, register: boolean) {
  const next = query.get('next')
  if ('needsSalon' in state) {
    // A verified phone can only open setup. Retain a plan from a login redirect
    // without replaying any checkout, review, or other dashboard parameters.
    const nested = next?.match(/^\/dashboard\/(?:new|subscription)\?([^#]*)/)?.[1]
    const choice = planChoice(query) ?? (nested && planChoice(new URLSearchParams(nested)))
    return '/dashboard/new' + (choice ? planQuery(choice) : '')
  }
  if (state.user.isAdmin) {
    return next && /^\/(admin|dashboard\/account)(\?|$)/.test(next) ? next : '/admin'
  }
  const plan = planDestination(state, query)
  if (plan) return plan
  if (next && /^\/(admin|dashboard)([/?]|$)/.test(next)) return next
  if (register && canCreateSalon(state)) return '/dashboard/new'
  return state.salons.length ? '/dashboard' : '/dashboard/new'
}

// Only an explicit choice in the last step should open the payment review.
export function setupDestination(choice: PlanChoice | null) {
  return choice ? '/dashboard/subscription' + planQuery(choice) + '&review=1' : '/dashboard'
}

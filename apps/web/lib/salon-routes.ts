import {
  canCreateSalon,
  periods,
  plans,
  salonProvider,
  type AuthState,
  type Period,
  type Plan,
  type Session,
} from '../../../packages/contracts'

const accountPath = '/dashboard/account'
const walletPath = accountPath + '/wallet'
const setupPath = '/dashboard/new'
const providerPath = '/dashboard/provider'
const customerPath = '/dashboard/customer'

type Query = Pick<URLSearchParams, 'get' | 'toString'>
export type PersonalView = 'customer' | 'provider'

export function dashboardSalon(session: Session) {
  return session.salons.find((salon) => salon.id === session.tenantId)
}

function providerMembership(session: Session) {
  return salonProvider(dashboardSalon(session))
}

function personalPage(path: string) {
  return path === accountPath || path === walletPath
}

export function personalView(session: Session, path: string, query: Query): PersonalView | undefined {
  if (session.customer) return 'customer'
  if (session.providerMode) return 'provider'
  const staff = dashboardSalon(session)?.staff
  if (
    providerMembership(session) &&
    (path === providerPath ||
      (personalPage(path) && (query.get('as') === 'provider' || staff?.role === 'member')))
  )
    return 'provider'
}

export function accountHref(view?: PersonalView, wallet = false) {
  const path = wallet ? walletPath : accountPath
  return view ? path + '?as=' + view : path
}

export function loginDestination(path: string, search = '') {
  const query = new URLSearchParams(search)
  const params = new URLSearchParams({ next: path + search })
  if (path === customerPath || query.get('as') === 'customer') params.set('as', 'customer')
  return (path === setupPath ? '/register' : '/login') + '?' + params
}

function dashboardHome(session: Session) {
  if (session.customer) return customerPath
  if (session.providerMode) return providerPath
  if (!session.tenantId) return setupPath
  return dashboardSalon(session)?.staff?.kind === 'provider' ? providerPath : '/dashboard'
}

export function dashboardRedirect(session: Session, path: string, query: Query): string | null {
  if (session.user.isAdmin) return personalPage(path) ? '/admin?tab=account' : '/admin'
  if (!session.tenantId) return path === setupPath ? null : setupPath
  if (session.customer) {
    if (path === customerPath) return null
    if (path === providerPath || (personalPage(path) && query.get('as') === 'provider'))
      return loginDestination(path, query.toString() ? '?' + query : '')
    if (!personalPage(path)) return customerPath
    if (query.get('as') === 'customer') return null
    const canonical = new URLSearchParams(query.toString())
    canonical.set('as', 'customer')
    return path + '?' + canonical
  }

  const salon = dashboardSalon(session)
  if (!salon) return '/'
  if (path === walletPath)
    return query.get('as') === 'customer'
      ? loginDestination(path, '?' + query)
      : accountHref(personalView(session, path, query))
  if (session.providerMode && path !== accountPath && path !== providerPath) return providerPath
  if (path === setupPath) return dashboardHome(session)
  if (path === customerPath) return loginDestination(path, query.toString() ? '?' + query : '')
  if (path === providerPath) return providerMembership(session) ? null : '/dashboard'
  if (personalPage(path)) {
    if (query.get('as') === 'customer') return loginDestination(path, '?' + query)
    return null
  }
  if (!salon.staff) return null
  if (path === '/dashboard/staff' && salon.staff.role !== 'member') return null
  if (path === '/dashboard' && (salon.staff.kind !== 'provider' || salon.staff.role !== 'member')) return null
  return dashboardHome(session)
}

export type PlanChoice = { plan: Plan; months: Period }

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
  const salon = dashboardSalon(session)
  if (salon && !salon.staff) return '/dashboard/subscription' + planQuery(choice)
  return canCreateSalon(session) ? setupPath + planQuery(choice) : dashboardHome(session)
}

function returnTo(value: string | null) {
  if (!value?.startsWith('/') || value.startsWith('//')) return null
  const base = 'https://miray.invalid'
  if (!URL.canParse(value, base)) return null
  const url = new URL(value, base)
  return url.origin === base ? url : null
}

export function signInDestination(state: AuthState, query: Query) {
  const next = returnTo(query.get('next'))
  const path = next?.pathname
  const target = next && next.pathname + next.search + next.hash

  if ('needsSalon' in state || (!state.tenantId && !state.user.isAdmin)) {
    // Retain a valid starting plan without replaying checkout or review parameters.
    const nested =
      next && (path === setupPath || path === '/dashboard/subscription') && planChoice(next.searchParams)
    const choice = planChoice(query) ?? nested
    return setupPath + (choice ? planQuery(choice) : '')
  }
  if (state.user.isAdmin)
    return path === accountPath ? '/admin?tab=account' : target && path === '/admin' ? target : '/admin'
  if (next && path && target && (path === '/dashboard' || path.startsWith('/dashboard/'))) {
    const redirect = dashboardRedirect(state, path, next.searchParams)
    if (!redirect) return target
    if (personalPage(path) && redirect.startsWith(path + '?')) return redirect
  }
  return planDestination(state, query) ?? dashboardHome(state)
}

export function platformSiteLink(path: string, workspaceOrigin?: string) {
  if (!workspaceOrigin) return path
  const root = new URL(workspaceOrigin)
  root.hostname = root.hostname.slice(root.hostname.indexOf('.') + 1)
  return new URL(path, root).href
}

// Only an explicit choice in the last step should open the payment review.
export function setupDestination(choice: PlanChoice | null) {
  return choice ? '/dashboard/subscription' + planQuery(choice) + '&review=1' : '/dashboard'
}

export function launchRequest(query: Query) {
  const id = query.get('request')
  return id && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id) ? id : null
}

export function launchQuery(requestId: string, choice: PlanChoice | null) {
  const query = new URLSearchParams(choice ? planQuery(choice) : undefined)
  query.set('request', requestId)
  return query
}

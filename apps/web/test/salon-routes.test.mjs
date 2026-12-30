import assert from 'node:assert/strict'
import { test } from 'node:test'
import { require as loadTS } from 'tsx/cjs/api'

const { canCreateSalon, ownedSalon } = loadTS('../../../packages/contracts/index.ts', import.meta.url)
const {
  accountHref,
  dashboardRedirect,
  dashboardSalon,
  loginDestination,
  personalView,
  planChoice,
  planDestination,
  platformSiteLink,
  setupDestination,
  signInDestination,
} = loadTS('../lib/salon-routes.ts', import.meta.url)
const member = { id: 'team', staff: { role: 'member' } }
const own = { id: 'own', suspended: true, plan: null }
const account = { user: { isAdmin: false }, salons: [], tenantId: null }
const worker = { ...account, salons: [member] }
const mixed = { ...worker, salons: [member, own] }
const selection = new URLSearchParams('plan=pro&months=3')

test('new phones can only enter salon setup, retaining a validated plan from either entry point', () => {
  const pending = { needsSalon: true, phone: '09120000001' }
  const next = (path) => new URLSearchParams({ next: path })
  {
    const destination = (query) => signInDestination(pending, query)
    assert.equal(destination(new URLSearchParams()), '/dashboard/new')
    assert.equal(destination(selection), '/dashboard/new?plan=pro&months=3')
    for (const page of ['new', 'subscription']) {
      assert.equal(
        destination(next('/dashboard/' + page + '?plan=base&months=6&review=1&checkoutId=abc')),
        '/dashboard/new?plan=base&months=6',
      )
    }
    for (const path of [
      '/admin',
      '/dashboard/account',
      '/dashboard/new?plan=invalid',
      '/dashboard/wallet?plan=pro',
      '//example.org/dashboard/subscription?plan=base',
      'https://example.org/dashboard/new?plan=pro',
    ]) {
      assert.equal(destination(next(path)), '/dashboard/new')
    }
  }
})

test('login entry respects salon, provider and customer portals', () => {
  const empty = new URLSearchParams()
  const admin = { ...account, user: { isAdmin: true } }
  const tenant = { ...worker, tenantId: member.id }
  const owner = { ...mixed, tenantId: own.id }
  const provider = { ...tenant, salons: [{ ...member, staff: { ...member.staff, kind: 'provider' } }] }
  assert.equal(signInDestination(admin, selection), '/admin')
  assert.equal(signInDestination(owner, selection), '/dashboard/subscription?plan=pro&months=3')
  assert.equal(signInDestination(account, empty), '/dashboard/new')
  assert.equal(signInDestination(tenant, empty), '/dashboard')
  assert.equal(signInDestination(provider, empty), '/dashboard/provider')
  assert.equal(signInDestination({ ...tenant, customer: { id: member.id } }, empty), '/dashboard/customer')
})

test('another salon can be registered only through the platform', () => {
  assert.ok(canCreateSalon(account))
  assert.ok(canCreateSalon(mixed))
  assert.equal(ownedSalon(mixed), own)
  assert.equal(canCreateSalon({ ...worker, tenantId: member.id }), false)
  assert.equal(canCreateSalon({ ...account, user: { isAdmin: true } }), false)
})

test('the workspace only reflects the current hostname', () => {
  assert.equal(dashboardSalon(mixed), undefined)
  assert.equal(dashboardSalon({ ...mixed, tenantId: own.id }), own)
  const tenant = { ...worker, tenantId: member.id }
  assert.equal(dashboardSalon(tenant), member)
  assert.equal(planDestination(tenant, selection), '/dashboard')
})

test('plan and period survive onboarding and open subscription review on the salon host', () => {
  assert.equal(planDestination(account, selection), '/dashboard/new?plan=pro&months=3')
  const owner = { ...mixed, tenantId: own.id }
  assert.equal(planDestination(owner, selection), '/dashboard/subscription?plan=pro&months=3')
  assert.equal(planDestination(owner, new URLSearchParams('plan=bad')), null)
  assert.equal(
    planDestination(owner, new URLSearchParams('plan=base&months=2')),
    '/dashboard/subscription?plan=base&months=1',
  )
})

test('the final onboarding decision overrides marketing links without starting payment', () => {
  const incoming = new URLSearchParams('plan=pro&months=3&review=1')
  assert.deepEqual(planChoice(incoming), { plan: 'pro', months: 3 })
  assert.equal(
    planDestination({ ...mixed, tenantId: own.id }, incoming),
    '/dashboard/subscription?plan=pro&months=3',
  )
  assert.equal(setupDestination(null), '/dashboard')
  assert.equal(
    setupDestination({ plan: 'base', months: 6 }),
    '/dashboard/subscription?plan=base&months=6&review=1',
  )
  assert.equal(setupDestination(planChoice(new URLSearchParams('plan=invalid'))), '/dashboard')
})

test('customer wallet returns keep the payment query and select customer sign-in', () => {
  const owner = { ...mixed, tenantId: own.id }
  const customer = { ...owner, salons: [], customer: { id: own.id } }
  const path = '/dashboard/account/wallet'
  const callback = '?as=customer&depositId=one&Status=OK'
  const query = new URLSearchParams(callback)
  assert.equal(accountHref('customer', true), path + '?as=customer')
  const login = new URL(loginDestination(path, callback), 'http://salon.localhost')
  assert.equal(login.searchParams.get('as'), 'customer')
  assert.equal(login.searchParams.get('next'), path + callback)
  assert.equal(dashboardRedirect(owner, path, query), login.pathname + login.search)
  assert.equal(signInDestination(customer, login.searchParams), path + callback)
  assert.equal(dashboardRedirect(customer, '/dashboard/wallet', query), '/dashboard/customer')
  assert.equal(
    dashboardRedirect(owner, '/dashboard/customer', query),
    loginDestination('/dashboard/customer', callback),
  )
  const legacy = new URLSearchParams({ next: path + '?depositId=one&Status=OK' })
  assert.equal(signInDestination(customer, legacy), path + '?depositId=one&Status=OK&as=customer')
})

test('an owner who provides services keeps the provider frame across shared account pages', () => {
  const owner = {
    ...mixed,
    tenantId: own.id,
    salons: [{ ...own, provider: { ...member.staff, kind: 'provider' } }],
  }
  const plain = new URLSearchParams()
  const path = '/dashboard/account'
  const providerView = new URLSearchParams('as=provider')
  assert.equal(personalView(owner, '/dashboard/provider', plain), 'provider')
  assert.equal(personalView(owner, path, providerView), 'provider')
  assert.equal(personalView(owner, path, plain), undefined)
  assert.equal(accountHref('provider'), path + '?as=provider')
  assert.equal(dashboardRedirect(owner, path, providerView), null)
  const next = new URLSearchParams({ next: path + '?as=provider' })
  assert.equal(signInDestination(owner, next), path + '?as=provider')
  const customer = { ...owner, salons: [], customer: { id: own.id } }
  assert.equal(dashboardRedirect(customer, path, providerView), loginDestination(path, '?as=provider'))
  const worker = { ...owner, salons: [{ ...own, staff: { kind: 'provider', role: 'member' } }] }
  assert.equal(
    signInDestination(worker, new URLSearchParams({ next: '/dashboard/wallet' })),
    '/dashboard/provider',
  )
  assert.equal(personalView(worker, path, plain), 'provider')
  for (const role of ['member', 'reception', 'manager']) {
    const employee = { ...owner, salons: [{ ...own, staff: { kind: 'employee', role } }] }
    assert.equal(
      signInDestination(employee, new URLSearchParams({ next: '/dashboard/provider' })),
      '/dashboard',
    )
    assert.equal(
      dashboardRedirect(employee, '/dashboard/staff', plain),
      role === 'member' ? '/dashboard' : null,
    )
  }
})

test('platform help links leave the salon host, preserving local ports and configured domains', () => {
  assert.equal(platformSiteLink('/contact', 'http://paksima.localhost:3419'), 'http://localhost:3419/contact')
  assert.equal(
    platformSiteLink('/docs#domains', 'https://paksima.getmiray.ir'),
    'https://getmiray.ir/docs#domains',
  )
  assert.equal(platformSiteLink('/contact', 'https://paksima.miray.example'), 'https://miray.example/contact')
  assert.equal(platformSiteLink('/contact'), '/contact')
})

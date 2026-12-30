import assert from 'node:assert/strict'
import { test } from 'node:test'
import { require as loadTS } from 'tsx/cjs/api'

const { canCreateSalon, ownedSalon } = loadTS('../../../packages/contracts/index.ts', import.meta.url)
const { dashboardSalon, planChoice, planDestination, setupDestination, signInDestination } = loadTS(
  '../lib/salon-routes.ts',
  import.meta.url,
)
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

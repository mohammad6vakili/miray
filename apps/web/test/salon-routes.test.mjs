import assert from 'node:assert/strict'
import { test } from 'node:test'
import { require as loadTS } from 'tsx/cjs/api'

const { canCreateSalon, ownedSalon } = loadTS('../../../packages/contracts/index.ts', import.meta.url)
const { dashboardSalon, planChoice, planDestination, setupDestination } = loadTS(
  '../lib/salon-routes.ts',
  import.meta.url,
)
const member = { id: 'team', staff: { role: 'member' } }
const own = { id: 'own', suspended: true, plan: null }
const account = { user: { isAdmin: false }, salons: [], tenantId: null }
const worker = { ...account, salons: [member] }
const mixed = { ...worker, salons: [member, own] }
const selection = new URLSearchParams('plan=pro&months=3')

test('registration is for eligible accounts on the platform, regardless of staff memberships', () => {
  assert.ok(canCreateSalon(account))
  assert.ok(canCreateSalon(worker))
  assert.equal(ownedSalon(mixed), own)
  assert.equal(canCreateSalon(mixed), false)
  assert.equal(canCreateSalon({ ...worker, tenantId: member.id }), false)
  assert.equal(canCreateSalon({ ...account, user: { isAdmin: true } }), false)
})

test('direct links and payment returns use the owned salon without changing staff-only access', () => {
  assert.equal(dashboardSalon(mixed, '/dashboard', member.id), member)
  assert.equal(dashboardSalon(mixed, '/dashboard/staff', member.id), member)
  assert.equal(dashboardSalon(mixed, '/dashboard', 'stale-id'), own)
  for (const page of ['subscription', 'settings', 'domain', 'sms', 'wallet', 'new']) {
    assert.equal(dashboardSalon(mixed, '/dashboard/' + page, member.id), own)
    assert.equal(dashboardSalon(worker, '/dashboard/' + page, own.id), member)
  }
  const tenant = { ...worker, tenantId: member.id }
  assert.equal(dashboardSalon(tenant, '/dashboard', own.id), member)
  assert.equal(planDestination(tenant, selection), '/dashboard')
})

test('plan and period survive onboarding once without allowing another salon', () => {
  assert.equal(planDestination(account, selection), '/dashboard/new?plan=pro&months=3')
  assert.equal(planDestination(worker, selection), '/dashboard/new?plan=pro&months=3')
  assert.equal(planDestination(mixed, selection), '/dashboard/subscription?plan=pro&months=3')
  assert.equal(planDestination(mixed, new URLSearchParams('plan=bad')), null)
  assert.equal(
    planDestination(mixed, new URLSearchParams('plan=base&months=2')),
    '/dashboard/subscription?plan=base&months=1',
  )
})

test('the final onboarding decision overrides marketing links without starting payment', () => {
  const incoming = new URLSearchParams('plan=pro&months=3&review=1')
  assert.deepEqual(planChoice(incoming), { plan: 'pro', months: 3 })
  assert.equal(planDestination(mixed, incoming), '/dashboard/subscription?plan=pro&months=3')
  assert.equal(setupDestination(null), '/dashboard')
  assert.equal(
    setupDestination({ plan: 'base', months: 6 }),
    '/dashboard/subscription?plan=base&months=6&review=1',
  )
  assert.equal(setupDestination(planChoice(new URLSearchParams('plan=invalid'))), '/dashboard')
})

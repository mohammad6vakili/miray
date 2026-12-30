import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { adminPhone, boot, callback, client, ownerPhone, salonContact, testPassword } from './fixture.mjs'

test('one identity uses separate salon sessions, roles and payments', async (t) => {
  const base = await boot(t)
  const root = client(base, 'localhost:3412')
  const admin = client(base, 'localhost')
  const ownerName = 'آوا مدنی'
  const credentials = { phone: ownerPhone, password: testPassword }
  const setup = { ...salonContact, ownerName, name: 'سالن یاس' }
  const passwordLogin = (account, phone, intent) =>
    account.send('/auth/login', 'POST', { phone, password: testPassword, intent })

  await root.send('/auth/start', 'POST', { phone: ownerPhone }, 403)
  assert.deepEqual(await root.login(ownerPhone), { needsSalon: true, phone: ownerPhone })
  assert.equal((await root.send('/auth/setup')).phone, ownerPhone)
  await root.send('/me', 'GET', undefined, 401)
  await root.send('/admin', 'GET', undefined, 401)
  const oldSetup = root.copy()
  const created = await root.raw('/salons', 'POST', { ...setup, slug: 'yas' })
  assert.equal(created.status, 201)
  const cookies = created.headers.getSetCookie()
  assert.ok(cookies.some((header) => header.startsWith('miray_setup=;')))
  assert.ok(cookies.every((header) => !header.startsWith('miray_session=')))
  const salon = await created.json()
  assert.equal(salon.launch.origin, 'http://yas.localhost:3412')
  const launchClients = [client(base, 'yas.localhost:3412'), client(base, 'yas.localhost:3412')]
  const impostor = client(base, 'laleh.localhost:3412')
  await oldSetup.send('/auth/setup', 'GET', undefined, 401)
  await root.send('/me', 'GET', undefined, 401)
  await root.send('/salons/' + salon.id + '/settings', 'GET', undefined, 401)
  await root.copy().send('/me', 'GET', undefined, 401, 'yas.localhost:3412')
  const recheck = await root.raw('/auth/login', 'POST', { ...credentials, intent: 'setup' })
  assert.equal(recheck.status, 201)
  assert.match(recheck.headers.get('set-cookie'), /^miray_setup=.*Max-Age=1800/)
  await root.send('/me', 'GET', undefined, 401)
  assert.deepEqual(
    (await root.send('/salons/mine')).map(({ id }) => id),
    [salon.id],
  )
  const second = await root.send('/salons', 'POST', { ...setup, name: 'سالن لاله', slug: 'laleh' })
  await root.send('/auth/setup', 'GET', undefined, 401)
  await impostor.send('/auth/launch', 'POST', { token: salon.launch.token }, 401)
  const double = await Promise.all(
    launchClients.map((browser) => browser.request('/auth/launch', 'POST', { token: salon.launch.token })),
  )
  assert.deepEqual(double.map((attempt) => attempt.status).sort(), [201, 401])
  const one = launchClients[double.findIndex(({ status }) => status === 201)]
  await root.send('/me', 'GET', undefined, 401)
  await passwordLogin(root, ownerPhone, 'setup')
  assert.deepEqual(
    new Set((await root.send('/salons/mine')).map(({ id }) => id)),
    new Set([salon.id, second.id]),
  )
  await root.send('/auth/logout', 'POST', { intent: 'setup' })
  await one.send('/salons/mine', 'GET', undefined, 403)
  const two = client(base, 'laleh.localhost:3412')
  await two.send('/auth/launch', 'POST', { token: second.launch.token })
  assert.equal((await one.send('/me')).user.id, (await two.send('/me')).user.id)
  assert.deepEqual((await one.send('/me')).alternateRoles, ['customer'])
  await one.send('/me', 'PATCH', { name: ownerName, birthDate: '2001-02-29' }, 400)
  await one.send('/me', 'PATCH', { name: ownerName, birthDate: '9999-01-01' }, 400)
  assert.equal((await two.send('/me')).user.birthDate, null)
  await one.send('/me', 'PATCH', { name: ownerName, birthDate: '2000-02-29' }, 200)
  assert.equal((await two.send('/me')).user.birthDate, '2000-02-29')
  await two.send('/me', 'PATCH', { name: ownerName }, 200)
  assert.equal((await one.send('/me')).user.birthDate, '2000-02-29')
  await two.send('/me', 'PATCH', { name: ownerName, birthDate: null }, 200)
  assert.equal((await one.send('/me')).user.birthDate, null)
  assert.equal((await one.send('/me')).user.bio, null)
  const bio = 'مدیر سالن یاس\nعلاقه‌مند به آموزش'
  await one.send('/me', 'PATCH', { name: ownerName, bio: '  ' + bio.replace('\n', '\r\n') + '  ' }, 200)
  assert.equal((await two.send('/me')).user.bio, bio)
  const fullBio = 'آ'.repeat(300)
  await two.send('/me', 'PATCH', { name: ownerName, bio: fullBio }, 200)
  await two.send('/me', 'PATCH', { name: ownerName, bio: fullBio + 'ب' }, 400)
  await two.send('/me', 'PATCH', { name: ownerName, bio: { text: 'نامعتبر' } }, 400)
  await two.send('/me', 'PATCH', { name: ownerName }, 200)
  assert.equal((await one.send('/me')).user.bio, fullBio)
  await two.send('/me', 'PATCH', { name: ownerName, bio: null }, 200)
  assert.equal((await one.send('/me')).user.bio, null)
  assert.deepEqual(
    (await one.send('/me')).salons.map(({ id }) => id),
    [salon.id],
  )
  const { branches } = await one.send('/salons/' + salon.id + '/settings')
  assert.equal(branches.length, 1)
  await two.send('/salons/' + salon.id + '/wallet', 'GET', undefined, 404)
  await one.send('/salons/' + second.id + '/payments', 'GET', undefined, 404)

  const pathToPay = '/salons/' + salon.id
  const choice = { plan: 'pro', months: 1 }
  const quote = await one.send(pathToPay + '/subscription/quote', 'POST', choice)
  const payment = callback(
    await one.send(pathToPay + '/subscribe', 'POST', {
      ...choice,
      quoteId: quote.id,
      requestId: randomUUID(),
    }),
  )
  await two.send(pathToPay + '/subscription/verify', 'POST', payment, 404)
  await two.send('/salons/' + second.id + '/subscription/verify', 'POST', payment, 404)
  assert.equal((await one.send(pathToPay + '/subscription/verify', 'POST', payment)).status, 'paid')
  assert.equal((await two.send('/me')).salons[0].plan, null)

  // A shared owner must reauthenticate if a custom hostname is reassigned.
  await passwordLogin(admin, adminPhone)
  const signup = { phone: '09123450000', intent: 'setup' }
  await admin.send('/auth/start', 'POST', signup)
  await admin.send('/auth/verify', 'POST', { ...signup, code: '1234' })
  assert.equal((await admin.send('/me')).user.isAdmin, true)
  await admin.send('/auth/logout', 'POST', { intent: 'setup' })
  assert.equal((await admin.send('/admin')).salons.length, 2)
  await admin.send('/auth/setup', 'GET', undefined, 401)

  const domain = 'salon.example.org'
  await one.send(pathToPay + '/domain', 'POST', { domain })
  await admin.send('/admin' + pathToPay, 'PATCH', { domain, domainStatus: 'active' })
  const custom = client(base, domain)
  assert.equal((await passwordLogin(custom, ownerPhone)).tenantId, salon.id)
  await one.send(pathToPay + '/domain', 'DELETE')
  const secondPath = '/salons/' + second.id
  const current = (await two.send('/me')).salons[0]
  await admin.send('/admin' + secondPath, 'PATCH', {
    plan: 'pro',
    months: 1,
    billingRevision: current.billingRevision,
    requestId: randomUUID(),
  })
  await two.send(secondPath + '/domain', 'POST', { domain })
  await admin.send('/admin' + secondPath, 'PATCH', { domain, domainStatus: 'active' })
  await custom.send('/me', 'GET', undefined, 401)
  assert.equal((await passwordLogin(custom, ownerPhone)).tenantId, second.id)

  await one.send('/admin', 'GET', undefined, 403)
  await client(base, 'yas.localhost').send(
    '/auth/login',
    'POST',
    { phone: adminPhone, password: testPassword },
    403,
  )
  const fromAdmin = await admin.send('/admin/salons', 'POST', {
    ...setup,
    ownerPhone,
    slug: 'yas-admin',
    plan: 'base',
    months: 1,
  })
  assert.equal(fromAdmin.owner.id, (await one.send('/me')).user.id)
  const rosterHost = client(base, 'yas-admin.localhost')
  await passwordLogin(rosterHost, ownerPhone)
  const path = '/salons/' + fromAdmin.id + '/staff'
  const roster = await rosterHost.send(path)
  const profile = await rosterHost.send(path, 'POST', {
    phone: ownerPhone,
    name: ownerName,
    ownProfile: true,
    role: 'member',
    kind: 'provider',
    branchIds: [roster.branches[0].id],
  })
  assert.equal((await rosterHost.send('/me')).salons[0].provider.id, profile.members[0].id)
  assert.deepEqual((await rosterHost.send('/me')).alternateRoles, ['customer', 'provider'])

  const workerPhone = '09124567890'
  const worker = await rosterHost.send(path, 'POST', {
    phone: workerPhone,
    name: 'ترانه فراهانی',
    role: 'member',
    kind: 'provider',
    password: testPassword,
    branchIds: [roster.branches[0].id],
  })
  const added = worker.members.find((row) => row.phone === workerPhone)
  await rosterHost.send(path + '/' + added.id, 'PATCH', { invited: true, version: added.version }, 200)
  const switches = rosterHost.copy()
  assert.deepEqual(
    await switches.send('/auth/start', 'POST', {
      intent: 'customer',
      fromAccount: true,
      phone: ownerPhone,
    }),
    { step: 'code', needsName: false, joining: true },
  )
  await switches.send('/auth/verify', 'POST', { intent: 'customer', phone: ownerPhone, code: '1234' })
  const customerView = await switches.send('/me')
  assert.equal(customerView.entryRole, 'customer')
  assert.deepEqual(customerView.alternateRoles, ['owner', 'provider'])

  const team = client(base, 'yas-admin.localhost')
  assert.equal((await passwordLogin(team, workerPhone)).salons[0].staff.kind, 'provider')
  const providerEntry = client(base, 'yas-admin.localhost')
  assert.deepEqual(await passwordLogin(providerEntry, workerPhone, 'entry'), {
    roles: ['provider', 'customer'],
  })
  await providerEntry.send('/auth/role', 'POST', { role: 'provider' })
  assert.equal((await providerEntry.send('/me')).providerMode, true)
  await providerEntry.send('/salons/' + fromAdmin.id + '/settings', 'GET', undefined, 403)
  await providerEntry.send(path + '/export', 'GET', undefined, 403)
  assert.equal((await providerEntry.send(path)).members.find((row) => row.id === added.id).canSchedule, false)
  await root.send('/auth/login', 'POST', { phone: workerPhone, password: testPassword }, 403)
  await two.send('/auth/login', 'POST', { phone: workerPhone, password: testPassword }, 403)
  const otherRegistered = await admin.send('/admin/salons', 'POST', {
    ...setup,
    ownerPhone,
    slug: 'another-team',
    plan: 'base',
    months: 1,
  })
  const otherTeam = client(base, 'another-team.localhost')
  await passwordLogin(otherTeam, ownerPhone)
  const otherPath = '/salons/' + otherRegistered.id + '/staff'
  const otherRoster = await otherTeam.send(otherPath)
  const otherStaff = await otherTeam.send(otherPath, 'POST', {
    phone: workerPhone,
    name: 'ترانه فراهانی',
    role: 'reception',
    kind: 'employee',
    password: 'does-not-overwrite-password',
    branchIds: [otherRoster.branches[0].id],
  })
  const member = otherStaff.members[0]
  await otherTeam.send(otherPath + '/' + member.id, 'PATCH', { invited: true, version: member.version }, 200)
  const secondJob = await passwordLogin(client(base, 'another-team.localhost'), workerPhone)
  assert.equal(secondJob.salons[0].staff.kind, 'employee')
  assert.equal(secondJob.user.id, (await team.send('/me')).user.id)

  const customer = client(base, 'yas.localhost:3412')
  const phone = '09121110000'
  await customer.send('/auth/start', 'POST', { phone }, 403)
  assert.deepEqual(await customer.send('/auth/start', 'POST', { phone, intent: 'customer' }), {
    step: 'code',
    needsName: true,
    joining: true,
  })
  const registration = await customer.send('/auth/verify', 'POST', {
    phone,
    code: '1234',
    intent: 'customer',
    name: 'سارا نوری',
  })
  assert.equal(registration.customer.id, salon.id)
  assert.equal((await customer.send('/me')).customer.id, salon.id)
  const secondCustomer = client(base, 'laleh.localhost:3412')
  await secondCustomer.send('/auth/login', 'POST', { phone, password: testPassword, intent: 'customer' }, 403)
  await secondCustomer.send('/auth/start', 'POST', { phone, intent: 'entry' })
  assert.equal(
    (await secondCustomer.send('/auth/verify', 'POST', { phone, code: '1234', intent: 'customer' })).user.id,
    registration.user.id,
  )
  await admin.send('/admin' + pathToPay, 'PATCH', { suspended: true })
  const suspended = client(base, 'yas.localhost:3412')
  const denied = await suspended.raw('/auth/start', 'POST', { phone: '09121110001', intent: 'customer' })
  assert.equal(denied.status, 403)
  assert.deepEqual(denied.headers.getSetCookie(), [])
  await suspended.send('/auth/request', 'POST', { phone, intent: 'customer', purpose: 'reset' }, 403)
  await customer.send('/me', 'GET', undefined, 403)
  assert.equal((await one.send('/me')).salons[0].suspended, true)
  await admin.send('/admin' + pathToPay, 'PATCH', { suspended: false })

  const dual = client(base, 'yas.localhost:3412')
  assert.deepEqual(await dual.send('/auth/start', 'POST', { phone: ownerPhone, intent: 'entry' }), {
    step: 'password',
  })
  assert.deepEqual(await passwordLogin(dual, ownerPhone, 'entry'), { roles: ['owner', 'customer'] })
  await dual.send('/me', 'GET', undefined, 401)
  await dual.send('/auth/role', 'POST', { role: 'provider' }, 403)
  await dual.copy().send('/auth/role', 'POST', { role: 'owner' }, 401, 'laleh.localhost:3412')
  assert.equal((await dual.send('/auth/role', 'POST', { role: 'customer' })).step, 'code')
  await dual.send('/auth/role', 'POST', { role: 'owner' }, 401)
  await dual.send('/auth/verify', 'POST', { phone: ownerPhone, code: '1234', intent: 'customer' })
  await dual.send('/salons/' + salon.id + '/settings', 'GET', undefined, 403)
  await dual.send(
    '/me/password',
    'PATCH',
    { currentPassword: testPassword, password: 'new-valid-password-2026' },
    403,
  )
  assert.equal((await dual.send('/me')).customer.id, salon.id)
  await dual.send('/me/theme', 'PATCH', { theme: 'dark' })
  assert.equal((await one.send('/me')).user.theme, 'dark')
})

test('a salon handoff can recover a lost creation or launch response without a duplicate salon', async (t) => {
  const base = await boot(t)
  const root = client(base, 'localhost:3412')
  const visitor = client(base, 'localhost:3412')
  const admin = client(base)
  const requestId = randomUUID()
  const draft = {
    ...salonContact,
    requestId,
    slug: 'recovery',
    ownerName: 'سارا کریمی',
    name: 'سالن بازیابی',
  }
  const statusPath = '/salons/launch/' + requestId

  await visitor.send(statusPath, 'GET', undefined, 401)
  await root.login(ownerPhone)
  assert.deepEqual(await root.send(statusPath), { status: 'pending' })

  // These browsers retain the original setup credential as if the first response was lost.
  const lostResponse = root.copy()
  const simultaneous = root.copy()
  const pair = await Promise.all([
    root.raw('/salons', 'POST', draft),
    simultaneous.raw('/salons', 'POST', draft),
  ])
  assert.deepEqual(
    pair.map((response) => response.status),
    [201, 201],
  )
  const records = await Promise.all(pair.map((response) => response.json()))
  const [salon] = records
  assert.deepEqual(records[1], salon)
  assert.deepEqual(salon.launch, { requestId, origin: 'http://recovery.localhost:3412' })
  const cookies = pair.flatMap((response) => response.headers.getSetCookie())
  assert.ok(cookies.some((header) => header.startsWith('miray_setup=;')))
  assert.ok(cookies.some((header) => header.startsWith('miray_handoff=')))
  assert.ok(cookies.every((header) => !header.startsWith('miray_session=')))

  const ready = { status: 'ready', salonId: salon.id, origin: salon.launch.origin }
  assert.deepEqual(await lostResponse.send(statusPath), ready)
  await root.send('/auth/setup', 'GET', undefined, 401)
  await root.send('/me', 'GET', undefined, 401)
  await visitor.send(statusPath, 'POST', undefined, 401)
  await root.send('/salons/launch/' + randomUUID(), 'GET', undefined, 401)

  const tenant = client(base, 'recovery.localhost:3412')
  const original = await root.send(statusPath, 'POST')
  const latest = await lostResponse.send(statusPath, 'POST')
  assert.notEqual(original.token, latest.token)
  await tenant.send('/auth/launch', 'POST', { token: original.token }, 401)
  await tenant.send('/auth/launch', 'POST', { token: latest.token })
  await client(base, 'recovery.localhost:3412').send('/auth/launch', 'POST', { token: latest.token }, 401)

  // The same root proof can recover even if the tenant's Set-Cookie did not reach the browser.
  assert.deepEqual(await root.send(statusPath), ready)
  const newTicket = await root.send(statusPath, 'POST')
  const retry = client(base, 'recovery.localhost:3412')
  await retry.send('/auth/launch', 'POST', { token: newTicket.token })
  assert.equal((await retry.send('/me')).tenantId, salon.id)
  assert.equal((await retry.send('/salons/' + salon.id + '/settings')).branches.length, 1)
  await admin.login(adminPhone)
  const data = await admin.send('/admin')
  assert.deepEqual(
    data.salons.map(({ id }) => id),
    [salon.id],
  )
  assert.equal(data.users.filter(({ phone }) => phone === ownerPhone).length, 1)
  await retry.send('/me/password', 'PATCH', {
    currentPassword: testPassword,
    password: 'recovered-password-2026',
  })
  await root.send(statusPath, 'POST', undefined, 401)
})

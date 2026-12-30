import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  adminPhone,
  boot,
  client,
  invalidFullNames,
  ownerFactory,
  ownerPhone,
  salonContact,
} from './fixture.mjs'

test('admin salon registration on behalf of an owner', async (t) => {
  const base = await boot(t)
  const admin = client(base)
  await admin.login(adminPhone)
  const session = await admin.send('/me')
  const path = '/admin/salons'
  const availability = path + '/availability/'
  const create = (body, status) => admin.send(path, 'POST', body, status)
  const data = {
    ...salonContact,
    ownerPhone,
    ownerName: 'پریسا درخشان زاده',
    name: 'سالن رز',
    slug: 'rose-3',
  }
  const { owner, phone, ownerName } = await ownerFactory(base)()
  await owner.send('/salons', 'POST', { ...salonContact, name: 'سالن آفتاب', slug: 'aftab', ownerName })

  await t.test(
    'only a signed-in platform admin can check addresses or create on behalf of another user',
    async () => {
      const pending = client(base)
      await pending.login('09120000002')
      const tenant = client(base, 'aftab.localhost')
      await tenant.login(phone)
      for (const [caller, status] of [
        [client(base), 401],
        [pending, 401],
        [owner, 403],
        [tenant, 403],
      ]) {
        await caller.send(availability + data.slug, 'GET', undefined, status)
        await caller.send(path, 'POST', data, status)
      }
      await admin.send(path, 'POST', data, 401, 'aftab.localhost')
      assert.deepEqual(await admin.send(availability + 'ADMIN'), { status: 'reserved' })
      assert.deepEqual(await admin.send(availability + 'AFTAB'), { status: 'taken' })
      await admin.send(availability + 'ab', 'GET', undefined, 400)
    },
  )

  await t.test(
    'invalid requests and conflicts leave users, salons and subscription history unchanged',
    async () => {
      const before = await admin.send('/admin')
      for (const change of [
        { ownerPhone: undefined },
        { ownerPhone: '02112345678' },
        ...invalidFullNames.map((ownerName) => ({ ownerName })),
        { name: '' },
        { slug: 'bad-' },
        ...Object.keys(salonContact).map((key) => ({ [key]: undefined })),
        { phone: '123' },
        { plan: 'pro' },
        { months: 1 },
        { plan: 'unknown', months: 1 },
        { plan: 'pro', months: 2 },
      ])
        await create({ ...data, ...change }, 400)
      const blocked = await create({ ...data, ownerPhone: adminPhone }, 400)
      assert.equal(blocked.code, 'ADMIN_OWNER')
      const mismatch = await create({ ...data, ownerPhone: phone }, 409)
      assert.equal(mismatch.code, 'OWNER_NAME_MISMATCH')
      for (const slug of ['admin', 'AFTAB']) {
        const conflict = await create({ ...data, slug, plan: 'pro', months: 3 }, 409)
        assert.equal(conflict.code, 'SALON_SLUG_TAKEN')
      }
      assert.deepEqual(await admin.send('/admin'), before)
    },
  )

  await t.test(
    'creation needs no owner OTP, keeps the admin session and leaves owner login protected',
    async () => {
      const contact = { province: 'گیلان', city: 'رشت', address: 'گلسار، پلاک ۲۲', phone: '01333334444' }
      assert.deepEqual(await admin.send(availability + 'ROSE-۳'), { status: 'available' })
      const response = await admin.raw(path, 'POST', {
        ...data,
        ...contact,
        ownerPhone: '+۹۸ (۹۱۲) ۰۰۰-۰۰۰۱',
        ownerName: '  پریسا   درخشان زاده  ',
        slug: 'Rose-۳',
        phone: '+۹۸ ۱۳ ۳۳۳۳۴۴۴۴',
      })
      assert.equal(response.status, 201)
      assert.deepEqual(response.headers.getSetCookie(), [])
      const salon = await response.json()
      assert.equal(salon.slug, data.slug)
      assert.equal(salon.owner.name, data.ownerName)
      assert.equal(salon.owner.phone, ownerPhone)
      assert.equal(salon.owner.isAdmin, false)
      assert.equal(salon.plan, null)
      assert.equal(salon.expiresAt, null)
      assert.deepEqual(await admin.send('/me'), session)
      assert.deepEqual(await admin.send(availability + data.slug), { status: 'taken' })
      const { salons, payments } = await admin.send('/admin')
      assert.deepEqual(
        salons.find((s) => s.id === salon.id),
        salon,
      )
      assert.ok(!payments.some((p) => p.salonId === salon.id))
      const account = client(base, salon.slug + '.localhost')
      await client(base).send(
        '/auth/verify',
        'POST',
        { phone: ownerPhone, code: '1234', intent: 'setup' },
        400,
      )
      const loggedIn = await account.login(ownerPhone)
      assert.equal(loggedIn.user.id, salon.owner.id)
      assert.deepEqual(
        loggedIn.salons.map((s) => s.id),
        [salon.id],
      )
      const { branches } = await account.send('/salons/' + salon.id + '/settings')
      assert.equal(branches.length, 1)
      assert.ok(branches[0].primary && branches[0].active)
      for (const [key, value] of Object.entries(contact)) {
        assert.equal(salon[key], value)
        assert.equal(branches[0][key], value)
      }
    },
  )

  await t.test(
    'concurrent admin registrations keep a single owner and separate salons and grants',
    async () => {
      const grant = { ...data, ownerPhone: '09120000003', plan: 'pro', months: 3 }
      const pending = client(base)
      await pending.login(grant.ownerPhone)
      const results = await Promise.all([
        admin.request(path, 'POST', { ...grant, slug: 'lily' }),
        admin.request(path, 'POST', { ...grant, slug: 'iris', ownerPhone: '+۹۸۹۱۲۰۰۰۰۰۰۳' }),
      ])
      assert.deepEqual(
        results.map(({ status }) => status),
        [201, 201],
      )
      const [one, two] = results.map(({ result }) => result)
      assert.equal(one.owner.id, two.owner.id)
      assert.notEqual(one.id, two.id)
      await pending.send('/salons/' + one.id + '/settings', 'GET', undefined, 401)
      const { users, salons, payments } = await admin.send('/admin')
      assert.equal(users.filter((u) => u.phone === grant.ownerPhone).length, 1)
      assert.equal(salons.filter((s) => s.owner.phone === grant.ownerPhone).length, 2)
      for (const salon of [one, two]) {
        assert.equal(salon.plan, grant.plan)
        assert.ok(Date.parse(salon.expiresAt) > Date.now())
        const grants = payments.filter((p) => p.salonId === salon.id)
        assert.equal(grants.length, 1)
        assert.equal(grants[0].source, 'admin')
        assert.equal(grants[0].action, 'grant')
        assert.equal(grants[0].amount, 0)
        assert.equal(grants[0].plan, grant.plan)
        assert.equal(grants[0].months, grant.months)
        assert.equal(grants[0].expiresAt, salon.expiresAt)
      }
    },
  )

  await t.test('existing staff gain ownership without losing their identity or staff access', async () => {
    const host = await create({ ...data, ownerPhone: '09120000004', slug: 'orchid', plan: 'pro', months: 1 })
    const manager = client(base, 'orchid.localhost')
    await manager.login(host.owner.phone)
    const salonPath = '/salons/' + host.id
    const { branches } = await manager.send(salonPath + '/settings')
    const staff = salonPath + '/staff'
    const {
      members: [member],
    } = await manager.send(staff, 'POST', {
      name: 'سارا کریمی',
      phone: '09120000005',
      password: salonContact.password,
      branchIds: [branches[0].id],
      kind: 'provider',
      role: 'member',
    })
    await manager.send(staff + '/' + member.id, 'PATCH', { version: member.version, invited: true })
    const teammate = client(base, 'orchid.localhost')
    await teammate.login(member.phone)
    const before = await teammate.send('/me')
    assert.equal(before.salons[0].staff.id, member.id)
    const application = { ...data, slug: 'daisy', ownerPhone: member.phone }
    const mismatch = await create(application, 409)
    assert.equal(mismatch.code, 'OWNER_NAME_MISMATCH')
    assert.deepEqual(await teammate.send('/me'), before)
    const personal = await create({ ...application, ownerName: member.name })
    assert.equal(personal.owner.id, before.user.id)
    assert.deepEqual(await teammate.send('/me'), before)
    const newOwner = client(base, 'daisy.localhost')
    await newOwner.login(member.phone)
    const after = await newOwner.send('/me')
    assert.deepEqual(after.user, before.user)
    assert.deepEqual(
      after.salons.map((s) => s.id),
      [personal.id],
    )
  })
})

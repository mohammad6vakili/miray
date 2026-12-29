import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { adminPhone, boot, callback, client, ownerFactory, salonContact } from './fixture.mjs'

test('wallet deposits credit the authenticated destination once after gateway verification', async (t) => {
  const base = await boot(t)
  const admin = client(base)
  const visitor = client(base)
  await admin.login(adminPhone)
  const next = ownerFactory(base)
  async function create(slug) {
    const { owner, phone, ownerName } = await next()
    const salon = await owner.send('/salons', 'POST', { ...salonContact, name: slug, slug, ownerName })
    return { owner, phone, salon, path: '/salons/' + salon.id + '/wallet' }
  }
  const { owner, phone, salon, path } = await create('atelier')
  const other = await create('studio')
  const personal = '/me/wallet'
  const salonDeposits = path + '/deposits'
  const checkout = (path, body) => owner.send(path + '/checkout', 'POST', body)

  assert.equal((await owner.send(personal)).available, 0)
  assert.deepEqual(await owner.send(path + '/balance'), { available: 0, held: 0 })
  await visitor.send(personal, 'GET', undefined, 401)
  await admin.send(personal, 'GET', undefined, 403)
  await other.owner.send(salonDeposits, 'GET', undefined, 404)
  await other.owner.send(salonDeposits + '/checkout', 'POST', { amount: 100, requestId: randomUUID() }, 404)

  for (const amount of [0, 99, 100.2, -100, '100', 1_000_000_001]) {
    for (const dest of [personal, salonDeposits])
      await owner.send(dest + '/checkout', 'POST', { amount, requestId: randomUUID() }, 400)
  }

  const amount = 123_456
  const order = { amount, requestId: randomUUID() }
  const [started, same] = await Promise.all([checkout(personal, order), checkout(personal, order)])
  assert.deepEqual(started, same)
  const personalReturn = callback(started)
  assert.equal((await owner.send(personal)).deposits[0].status, 'pending')
  assert.equal((await owner.send(personal)).available, 0)
  await owner.send(personal + '/checkout', 'POST', { ...order, amount: amount + 200 }, 409)
  await owner.send(salonDeposits + '/verify', 'POST', personalReturn, 404)
  await other.owner.send(personal + '/verify', 'POST', personalReturn, 404)
  await owner.send(personal + '/verify', 'POST', { ...personalReturn, authority: 'wrong' }, 409)
  const cancelled = await owner.send(personal + '/verify', 'POST', callback(started, 'NOK'))
  assert.deepEqual(cancelled, { status: 'cancelled', amount, refId: null })
  assert.equal((await owner.send(personal)).available, 0)
  const results = await Promise.all([
    owner.send(personal + '/verify', 'POST', personalReturn),
    owner.send(personal + '/verify', 'POST', { checkoutId: started.checkoutId }),
    owner.send(personal + '/verify', 'POST', personalReturn),
  ])
  assert.ok(
    results.every(
      ({ status, amount: paid, refId }) => status === 'paid' && paid === amount && refId === results[0].refId,
    ),
  )
  assert.deepEqual(await checkout(personal, order), results[0])
  const profileWallet = await owner.send(personal)
  assert.equal(profileWallet.available, amount)
  assert.equal(profileWallet.deposits.length, 1)
  assert.deepEqual(await owner.send(path + '/balance'), { available: 0, held: 0 })
  assert.equal((await other.owner.send(personal)).available, 0)

  const salonOrder = await checkout(salonDeposits, { amount, requestId: randomUUID() })
  const salonReturn = callback(salonOrder)
  await owner.send(personal + '/verify', 'POST', salonReturn, 404)
  await other.owner.send(salonDeposits + '/verify', 'POST', salonReturn, 404)
  const foreignHost = client(base, 'studio.localhost')
  // The owner of one salon cannot use a different salon's host to make a deposit.
  await foreignHost.send(salonDeposits + '/checkout', 'POST', { amount, requestId: randomUUID() }, 401)
  // Existing payments can be reconciled even if the salon stops accepting new deposits.
  await admin.send('/admin/salons/' + salon.id, 'PATCH', { suspended: true })
  await owner.send(salonDeposits + '/checkout', 'POST', { amount, requestId: randomUUID() }, 403)
  const verified = await owner.send(salonDeposits + '/verify', 'POST', salonReturn)
  assert.deepEqual(await owner.send(salonDeposits + '/verify', 'POST', salonReturn), verified)
  const wallet = await owner.send(path)
  assert.equal(wallet.available, amount)
  assert.equal(wallet.entries.length, 1)
  assert.equal(wallet.entries[0].refId, verified.refId)
  assert.equal(wallet.entries[0].kind, 'deposit')
  assert.equal(wallet.entries[0].description, 'افزایش موجودی آنلاین')
  assert.equal((await owner.send(personal)).available, amount)
  const overview = await admin.send('/admin/wallet')
  assert.deepEqual(
    overview.entries.find((e) => e.salonId === salon.id),
    wallet.entries[0],
  )
  assert.equal(overview.balances.find((b) => b.salonId === salon.id).available, amount)

  await admin.send('/admin/salons/' + salon.id, 'PATCH', { suspended: false })
  const tenant = client(base, 'atelier.localhost')
  await tenant.login(phone)
  assert.equal((await tenant.send(personal)).available, amount)
  assert.equal((await tenant.send(salonDeposits)).available, amount)

  const current = (await admin.send('/admin')).salons.find((item) => item.id === salon.id)
  await admin.send('/admin/salons/' + salon.id, 'PATCH', {
    plan: 'pro',
    months: 1,
    billingRevision: current.billingRevision,
    requestId: randomUUID(),
  })
  const salonPath = '/salons/' + salon.id
  const { branches } = await owner.send(salonPath + '/settings')
  const {
    members: [member],
  } = await owner.send(salonPath + '/staff', 'POST', {
    name: 'سارا کریمی',
    phone: '09123456787',
    password: salonContact.password,
    branchIds: [branches[0].id],
    kind: 'provider',
    role: 'member',
  })
  await owner.send(salonPath + '/staff/' + member.id, 'PATCH', { version: member.version, invited: true })
  const staff = client(base, 'atelier.localhost')
  const session = await staff.login(member.phone)
  assert.ok(session.salons.every((item) => item.staff))
  await staff.send(salonDeposits, 'GET', undefined, 404)
  const staffOrder = await staff.send(personal + '/checkout', 'POST', {
    amount: 400,
    requestId: randomUUID(),
  })
  await staff.send(personal + '/verify', 'POST', callback(staffOrder))
  assert.equal((await staff.send(personal)).available, 400)
  assert.equal((await owner.send(personal)).available, amount)
})

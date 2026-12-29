import { strict as assert } from 'node:assert'
import { readFile, readdir } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { test } from 'node:test'
import { adminPhone, boot, client, ownerPhone, salonContact } from './fixture.mjs'

test('two sessions of one mobile account can register only one salon and one primary branch', async (t) => {
  const base = await boot(t)
  const first = client(base)
  const second = client(base)
  const local = await first.login(ownerPhone)
  const international = await second.login('+۹۸ (۹۱۲) ۰۰۰-۰۰۰۱')
  assert.deepEqual(local, { needsSalon: true, phone: ownerPhone })
  assert.deepEqual(international, local)

  const phone = '02112345678'
  const choices = [
    { ...salonContact, slug: 'yas', name: 'سالن یاس', ownerName: 'آوا مدنی', phone },
    { ...salonContact, slug: 'laleh', name: 'سالن لاله', ownerName: 'نازنین پارسا', phone },
  ]
  const results = await Promise.all([
    first.request('/salons', 'POST', choices[0]),
    second.request('/salons', 'POST', choices[1]),
  ])
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409])
  const winner = results.findIndex((r) => r.status === 201)
  const salon = results[winner].result
  const loser = 1 - winner
  assert.equal(salon.slug, choices[winner].slug)
  assert.equal(results[loser].result.code, 'SALON_ALREADY_OWNED')

  const primary = async (session) => {
    const { salons, user } = await session.send('/me')
    assert.equal(user.name, choices[winner].ownerName)
    assert.deepEqual(
      salons.map((s) => s.id),
      [salon.id],
    )
    const { branches } = await session.send('/salons/' + salon.id + '/settings')
    assert.equal(branches.length, 1)
    assert.ok(branches[0].primary && branches[0].active)
    assert.equal(branches[0].phone, phone)
    return branches[0].id
  }
  // A losing registration cannot use its pre-creation token to access the winner's account.
  const clients = [first, second]
  await clients[loser].send('/me', 'GET', undefined, 401)
  await clients[loser].send('/salons/' + salon.id + '/settings', 'GET', undefined, 401)
  const signedIn = await clients[loser].login(ownerPhone)
  assert.equal(signedIn.user.id, (await clients[winner].send('/me')).user.id)
  assert.equal(await primary(first), await primary(second))

  // A used slug conflicts separately. The losing slug and shared contact line remain usable.
  const other = client(base)
  const original = await other.login('09120000002')
  const conflict = await other.send('/salons', 'POST', choices[winner], 409)
  assert.notEqual(conflict.code, 'SALON_ALREADY_OWNED')
  assert.match(conflict.message, /آدرس/)
  assert.deepEqual(await other.send('/me'), original)
  const admin = client(base)
  await admin.login(adminPhone)
  assert.ok(!(await admin.send('/admin')).users.some((user) => user.phone === original.phone))
  const another = await other.send('/salons', 'POST', choices[loser])
  assert.equal(another.slug, choices[loser].slug)
  assert.equal((await other.send('/me')).user.name, choices[loser].ownerName)
  assert.equal(another.phone, salon.phone)
  assert.notEqual(another.id, salon.id)
})

test('onboarding requires complete contact details and saves them on the primary branch', async (t) => {
  const base = await boot(t)
  const contact = { province: 'گیلان', city: 'رشت', address: 'خیابان گلسار، پلاک ۲۲', phone: '01333334444' }
  const owner = client(base)
  const pending = await owner.login(ownerPhone)
  const identity = { ownerName: 'پریسا درخشان زاده', name: 'سالن یاس', slug: 'yas-rasht' }
  const data = { ...identity, ...contact, password: salonContact.password, phone: '+۹۸ ۱۳ ۳۳۳۳۴۴۴۴' }
  const availability = '/salons/availability/' + data.slug
  await owner.send('/salons', 'POST', identity, 400)
  for (const key of Object.keys(contact)) {
    await owner.send('/salons', 'POST', { ...data, [key]: undefined }, 400)
    await owner.send('/salons', 'POST', { ...data, [key]: '   ' }, 400)
  }
  for (const province of ['رشت', 10]) {
    await owner.send('/salons', 'POST', { ...data, province }, 400)
  }
  assert.deepEqual(await owner.send('/me'), pending)
  assert.deepEqual(await owner.send(availability), { status: 'available' })
  const salon = await owner.send('/salons', 'POST', data)
  const { branches } = await owner.send('/salons/' + salon.id + '/settings')
  assert.equal(salon.plan, null)
  assert.equal(branches.length, 1)
  assert.equal(branches[0].primary, true)
  for (const [key, value] of Object.entries(contact)) {
    assert.equal(salon[key], value)
    assert.equal(branches[0][key], value)
  }
})

test('legacy ownership conflicts stop the migration without losing either salon or its branches', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const dir = new URL('../migrations/', import.meta.url)
  const migrate = async (name) => {
    const sql = await readFile(new URL(name, dir), 'utf8')
    await db.transaction((tx) => tx.exec(sql))
  }
  for (const name of (await readdir(dir)).sort()) {
    if (name.endsWith('.sql') && name < '012') await migrate(name)
  }
  const {
    rows: [first, second],
  } = await db.query(
    "INSERT INTO users(phone,name) VALUES ('09120000001','آوا مدنی'),('09120000002','نازنین پارسا') RETURNING id",
  )
  await db.query("INSERT INTO salons(owner_id,name,slug) VALUES ($1,'Yas','yas'),($1,'Laleh','laleh')", [
    first.id,
  ])
  const records = async () =>
    (
      await db.query(
        'SELECT s.id, s.slug, b.id AS branch FROM salons s JOIN branches b ON b.salon_id=s.id WHERE b.is_primary ORDER BY slug',
      )
    ).rows
  const before = await records()
  assert.equal(before.length, 2)
  const migration = '012_one_salon_per_owner.sql'
  await assert.rejects(migrate(migration), { code: '23505' })
  assert.deepEqual(await records(), before)
  await db.query("UPDATE salons SET owner_id=$1 WHERE slug='laleh'", [second.id])
  await migrate(migration)
  assert.deepEqual(await records(), before)
  await assert.rejects(db.query("UPDATE salons SET owner_id=$1 WHERE slug='laleh'", [first.id]), {
    code: '23505',
    constraint: 'salons_one_per_owner',
  })
})

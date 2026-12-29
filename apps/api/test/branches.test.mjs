import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import sharp from 'sharp'
import { adminPhone, boot, callback, client, ownerFactory, salonContact } from './fixture.mjs'

test('migration keeps existing contacts and restricts branches to the selected salon and owner', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  // Exercise FORCE ROW LEVEL SECURITY during the migration, as in production.
  await db.exec('CREATE ROLE migrator; GRANT CREATE ON SCHEMA public TO migrator; SET ROLE migrator')
  const folder = new URL('../migrations/', import.meta.url)
  const migrations = (await readdir(folder)).filter((name) => name.endsWith('.sql')).sort()
  const migrate = async (name) => {
    const sql = await readFile(new URL(name, folder), 'utf8')
    await db.transaction((tx) => tx.exec(sql))
  }
  for (const name of migrations) if (name < '007') await migrate(name)
  const scope = (value) => db.query("SELECT set_config('miray.scope',$1,false)", [JSON.stringify(value)])
  const rows = async (sql, params) => (await db.query(sql, params)).rows
  await scope({ admin: true })
  const [owner, other, third] = await rows(
    "INSERT INTO users(phone,name) VALUES ('09120000001','ملیکا امینی'), ('09120000002','الهه رستمی'), ('09120000003','درسا حسینی') RETURNING id",
  )
  const [first, second] = await rows(
    `INSERT INTO salons(owner_id, name, slug, phone, city, address)
     VALUES ($1,'Rose','rose','02112345678','تهران','سعادت آباد'), ($2,'Lily','lily','','','') RETURNING id`,
    [owner.id, other.id],
  )
  await scope({})
  for (const name of migrations) if (name.startsWith('007_')) await migrate(name)
  const read = 'SELECT salon_id,phone,city,address,is_primary FROM branches'
  for (const context of [
    {},
    { ownerId: owner.id },
    { slug: 'rose' },
    { ownerId: other.id, salonId: first.id },
    { ownerId: owner.id, salonId: second.id },
  ]) {
    await scope(context)
    assert.deepEqual(await rows(read), [])
  }
  await scope({ ownerId: owner.id, salonId: first.id })
  assert.deepEqual(await rows(read), [
    { salon_id: first.id, phone: '02112345678', city: 'تهران', address: 'سعادت آباد', is_primary: true },
  ])
  await assert.rejects(rows("INSERT INTO branches(salon_id,name) VALUES ($1,'Extra')", [second.id]), {
    code: '42501',
  })
  assert.deepEqual(await rows('DELETE FROM branches RETURNING id'), [])
  await scope({ ownerId: other.id, salonId: second.id })
  assert.deepEqual(await rows(read), [
    { salon_id: second.id, phone: '', city: '', address: '', is_primary: true },
  ])
  await scope({})
  for (const name of migrations) if (name >= '008' && name < '018') await migrate(name)
  // A city alone does not identify its province. Keep both legacy addresses intact.
  await scope({ ownerId: owner.id, salonId: first.id })
  const legacy = [{ province: '', city: 'تهران', address: 'سعادت آباد' }]
  assert.deepEqual(await rows('SELECT province,city,address FROM salons'), legacy)
  assert.deepEqual(await rows('SELECT province,city,address FROM branches'), legacy)
  await scope({ ownerId: third.id })
  const [created] = await rows(
    `INSERT INTO salons(owner_id,name,slug,province,city,address)
     VALUES ($1,'Iris','iris','گیلان','رشت','گلسار') RETURNING id`,
    [third.id],
  )
  await scope({ ownerId: third.id, salonId: created.id })
  assert.deepEqual(await rows('SELECT is_primary,enabled,province,city,address FROM branches'), [
    { is_primary: true, enabled: true, province: 'گیلان', city: 'رشت', address: 'گلسار' },
  ])
})

const contacts = ({ phone, province, city, address }) => ({ phone, province, city, address })
const morning = { start: '09:00', end: '12:00' }
const afternoon = { start: '14:30', end: '20:00' }
const week = (saturday) => [saturday, [morning], [morning], [morning], [morning], [afternoon], []]
const activeIds = (settings) =>
  settings.branches
    .filter((branch) => branch.active)
    .map(({ id }) => id)
    .sort()

test('salon settings and branch lifecycle on a disposable database', async (t) => {
  const base = await boot(t)
  const newOwner = ownerFactory(base)
  const admin = client(base)
  await admin.login(adminPhone)
  const create = async (slug) => {
    const { owner, phone, ownerName } = await newOwner()
    const salon = await owner.send('/salons', 'POST', {
      slug,
      ownerName,
      password: salonContact.password,
      name: 'سالن رز',
      phone: '۰۲۱۱۲۳۴۵۶۷۸',
      province: 'تهران',
      city: 'تهران',
      address: 'سعادت آباد',
    })
    const path = '/salons/' + salon.id
    const settings = path + '/settings'
    const branches = path + '/branches'
    const read = () => owner.send(settings)
    const add = (data, status) => owner.send(branches, 'POST', data, status)
    const update = (id, data, status) => owner.send(branches + '/' + id, 'PATCH', data, status)
    const remove = (id, status) => owner.send(branches + '/' + id, 'DELETE', undefined, status)
    async function grant(plan) {
      const {
        salon: { billingRevision },
      } = await read()
      await admin.send('/admin' + path, 'PATCH', {
        billingRevision,
        plan,
        months: 1,
        requestId: randomUUID(),
      })
    }
    return { owner, phone, salon, path, settings, branches, read, add, update, remove, grant }
  }

  await t.test('ownership and host isolation also cover nested branch IDs', async () => {
    const first = await create('first')
    const second = await create('second')
    const guest = client(base)
    const other = client(base)
    await other.login('09120000002')
    const tenant = client(base, 'first.localhost')
    await tenant.login(first.phone)
    const before = await second.read()
    const foreign = before.branches[0].id
    assert.deepEqual(await tenant.send(first.settings), await first.read())
    for (const [caller, status] of [
      [guest, 401],
      [admin, 403],
      [other, 401],
      [first.owner, 404],
      [tenant, 404],
    ]) {
      await caller.send(second.settings, 'GET', undefined, status)
      await caller.send(second.settings, 'PATCH', { name: 'Blocked' }, status)
      await caller.send(second.branches, 'POST', { name: 'Blocked' }, status)
      await caller.send(second.branches + '/' + foreign, 'PATCH', { city: 'Blocked' }, status)
      await caller.send(second.branches + '/' + foreign, 'DELETE', undefined, status)
    }
    await first.update(foreign, { name: 'Blocked' }, 404)
    await first.remove(foreign, 404)
    assert.deepEqual(await second.read(), before)
  })

  await t.test('salon details, private logo and legacy contact updates stay in sync', async () => {
    const { owner, salon, settings, path, read, update } = await create('details')
    const initial = await read()
    assert.equal(initial.branches.length, 1)
    const main = initial.branches[0]
    assert.ok(main.primary && main.enabled && main.active)
    assert.equal(main.hours, null)
    assert.deepEqual(contacts(main), contacts(salon))
    const jpeg = await sharp({ create: { width: 192, height: 192, channels: 3, background: '#9c0041' } })
      .jpeg()
      .withMetadata()
      .toBuffer()
    const details = { name: 'سالن یاس', instagram: 'yas.salon', description: 'خدمات زیبایی' }
    const saved = await owner.send(settings, 'PATCH', {
      ...details,
      logo: 'data:image/jpeg;base64,' + jpeg.toString('base64'),
    })
    assert.equal(saved.salon.name, details.name)
    assert.equal(saved.instagram, details.instagram)
    assert.equal(saved.description, details.description)
    assert.match(saved.logo, /^data:image\/webp;base64,/)
    assert.equal((await sharp(Buffer.from(saved.logo.split(',')[1], 'base64')).metadata()).exif, undefined)
    const me = await owner.send('/me')
    assert.equal(me.user.avatar, null)
    assert.equal(me.salons.find((item) => item.id === saved.salon.id).logo, saved.logo)
    for (const invalid of [
      { name: 'x' },
      { description: 'x'.repeat(601) },
      { instagram: 'bad..handle' },
      { logo: 'https://example.com/photo' },
      { plan: 'infinite' },
    ]) {
      await owner.send(settings, 'PATCH', invalid, 400)
    }
    assert.deepEqual(await read(), saved)
    assert.equal((await owner.send(settings, 'PATCH', { logo: null })).logo, null)

    const old = await owner.send(path, 'PATCH', {
      province: 'فارس',
      city: 'شیراز',
      address: 'معالی آباد',
      phone: '۰۷۱۳۲۱۴۵۶۷۸',
    })
    assert.equal(old.province, 'فارس')
    assert.deepEqual(contacts((await read()).branches[0]), contacts(old))
    const edited = await update(main.id, { province: 'اصفهان', city: 'اصفهان', phone: '+98 31 1234 5678' })
    assert.deepEqual(contacts(edited.salon), {
      province: 'اصفهان',
      city: 'اصفهان',
      address: 'معالی آباد',
      phone: '03112345678',
    })
    assert.deepEqual(contacts(edited.branches[0]), contacts(edited.salon))
    assert.deepEqual(await read(), edited)
    await Promise.all([
      owner.send(path, 'PATCH', { address: 'چهارباغ' }),
      update(main.id, { phone: '۰۳۱۳۲۱۴۵۶۷۸' }),
    ])
    const after = await read()
    assert.deepEqual(contacts(after.salon), {
      province: 'اصفهان',
      city: 'اصفهان',
      address: 'چهارباغ',
      phone: '03132145678',
    })
    assert.deepEqual(contacts(after.branches[0]), contacts(after.salon))
  })

  await t.test('address edits validate the merged fields and allow clearing the whole address', async () => {
    const { owner, path, read, update } = await create('addresses')
    const initial = await read()
    const [main] = initial.branches
    for (const change of [
      { province: 'شیراز' },
      { province: null },
      { province: '' },
      { city: '  ' },
      { address: '' },
    ]) {
      await update(main.id, change, 400)
      await owner.send(path, 'PATCH', change, 400)
    }
    assert.deepEqual(await read(), initial)

    const empty = { province: '', city: '', address: '' }
    const cleared = await update(main.id, empty)
    assert.deepEqual(contacts(cleared.salon), { ...empty, phone: main.phone })
    assert.deepEqual(contacts(cleared.branches[0]), contacts(cleared.salon))
    await owner.send(path, 'PATCH', { city: 'شیراز' }, 400)
    await update(main.id, { province: 'فارس' }, 400)
    assert.deepEqual(await read(), cleared)
  })

  await t.test('weekly shifts preserve closed days and reject invalid hours atomically', async () => {
    const { read, update } = await create('hours')
    const [{ id }] = (await read()).branches
    const hours = week([morning, afternoon])
    const saved = await update(id, { hours })
    assert.deepEqual(saved.branches[0].hours, hours)
    for (const invalid of [
      [],
      hours.slice(0, 6),
      week(null),
      week([null]),
      week([{ start: '9:00', end: '10:00' }]),
      week([{ start: '10:00', end: '24:00' }]),
      week([{ start: '13:00', end: '12:00' }]),
      week([{ start: '12:00', end: '12:00' }]),
      week([morning, { start: '11:59', end: '14:00' }]),
      week([afternoon, morning]),
      week([morning, afternoon, { start: '21:00', end: '22:00' }]),
    ])
      await update(id, { city: 'Blocked', hours: invalid }, 400)
    assert.deepEqual(await read(), saved)
    assert.equal((await update(id, { hours: null })).branches[0].hours, null)
  })

  await t.test('the last slot is atomic and the primary contact follows promotion', async () => {
    const { owner, phone, path, branches, read, add, update, remove, grant } = await create('capacity')
    const [main] = (await read()).branches
    await update(main.id, { enabled: false }, 409)
    await remove(main.id, 409)
    const north = {
      name: 'شعبه ۲',
      phone: '01398765432',
      province: 'گیلان',
      city: 'رشت',
      address: 'گلسار',
      hours: week([morning]),
    }
    await add(north, 403)
    await grant('base')
    await add(north, 403)
    await grant('pro')
    for (const invalid of [
      { name: ' ' },
      { name: 'x'.repeat(101) },
      { phone: '123' },
      { province: 'رشت' },
      { province: '' },
      { city: '' },
      { address: '  ' },
      { city: 'x'.repeat(81) },
      { address: 'x'.repeat(501) },
      { hours: [] },
      { primary: true },
    ]) {
      await add({ ...north, ...invalid }, 400)
    }
    const added = await add(north)
    const second = added.branches.find((branch) => !branch.primary)
    assert.deepEqual(contacts(added.salon), contacts(main))
    assert.deepEqual(contacts(second), contacts(north))
    assert.deepEqual(second.hours, north.hours)
    await add({ name: 'شعبه 2' }, 409)
    const tenant = client(base, 'capacity.localhost')
    await tenant.login(phone)
    const attempts = await Promise.all([
      owner.request(branches, 'POST', { name: 'غرب' }),
      tenant.request(branches, 'POST', { name: 'شرق' }),
    ])
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 403])
    const full = await read()
    assert.equal(full.branches.length, 3)
    const third = full.branches.find(({ id }) => id !== main.id && id !== second.id)
    assert.deepEqual(contacts(third), { phone: '', province: '', city: '', address: '' })
    await update(third.id, { name: second.name }, 409)
    await update(third.id, { enabled: false, primary: true }, 400)
    assert.equal(activeIds(await update(second.id, { enabled: false })).length, 2)
    await update(second.id, { primary: true }, 409)
    // Disabling a saved branch cannot free a creation slot.
    await add({ name: 'جنوب' }, 403)
    assert.equal((await read()).branches.length, 3)
    assert.equal(activeIds(await update(second.id, { enabled: true })).length, 3)
    await remove(third.id)
    assert.equal((await add({ name: 'جنوب' })).branches.length, 3)
    const changed = await update(second.id, { primary: true })
    assert.deepEqual(
      changed.branches.filter((branch) => branch.primary).map(({ id }) => id),
      [second.id],
    )
    assert.deepEqual(contacts(changed.salon), contacts(north))
    await remove(second.id, 409)
    await owner.send(path, 'PATCH', { province: 'البرز', city: 'کرج' })
    const primary = (await read()).branches.find((branch) => branch.primary)
    assert.equal(primary.province, 'البرز')
    assert.equal(primary.city, 'کرج')
    assert.ok((await remove(main.id)).branches.every((branch) => branch.id !== main.id))
  })

  await t.test('plan changes preserve disabled branches and suspension blocks writes', async () => {
    const { owner, path, settings, read, add, update, remove, grant } = await create('plan')
    await grant('infinite')
    for (const name of ['مرکز', 'شمال', 'شرق', 'غرب']) await add({ name })
    const all = await read()
    assert.equal(activeIds(all).length, 5)
    const [original, second, third, fourth, fifth] = all.branches
    await update(second.id, { enabled: false })
    await update(fifth.id, { primary: true })
    await grant('pro')
    const pro = await read()
    assert.deepEqual(activeIds(pro), [original.id, third.id, fifth.id].sort())
    assert.equal(pro.branches.find((b) => b.id === fourth.id).enabled, true)
    await update(second.id, { enabled: true }, 403)
    await add({ name: 'جنوب' }, 403)
    const downgrade = { plan: 'base', months: 1 }
    const quote = await owner.send(path + '/subscription/quote', 'POST', downgrade)
    const checkout = await owner.send(path + '/subscribe', 'POST', {
      ...downgrade,
      quoteId: quote.id,
      requestId: randomUUID(),
    })
    const { salon: pending } = await owner.send(path + '/subscription/verify', 'POST', callback(checkout))
    assert.deepEqual(activeIds(await read()), activeIds(pro))
    await owner.send(path + '/subscription/cancel', 'POST', { paymentId: pending.scheduled.paymentId })
    await grant('base')
    const limited = await read()
    assert.equal(limited.branches.length, 5)
    assert.deepEqual(activeIds(limited), [fifth.id])
    await update(original.id, { primary: true }, 409)
    await add({ name: 'جنوب' }, 403)
    await update(second.id, { enabled: true }, 403)
    await grant('infinite')
    assert.deepEqual(activeIds(await read()), [original.id, third.id, fourth.id, fifth.id].sort())
    // When a downgrade preserves more records than the plan allows, an existing
    // branch can still use an available active slot. New records remain blocked.
    await grant('pro')
    await update(third.id, { enabled: false })
    await update(fourth.id, { enabled: false })
    await add({ name: 'جنوب' }, 403)
    const switched = await update(second.id, { enabled: true })
    assert.deepEqual(activeIds(switched), [original.id, second.id, fifth.id].sort())
    assert.equal(switched.branches.length, 5)
    await update(third.id, { enabled: true }, 403)
    await admin.send('/admin' + path, 'PATCH', { suspended: true })
    await owner.send(settings, 'PATCH', { name: 'Blocked' }, 403)
    await add({ name: 'Blocked' }, 403)
    await update(original.id, { name: 'Blocked' }, 403)
    await remove(original.id, 403)
  })
})

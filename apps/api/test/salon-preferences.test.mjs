import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import sharp from 'sharp'
import { require as loadTS } from 'tsx/cjs/api'
import { adminPhone, boot, client, ownerFactory, salonContact } from './fixture.mjs'

const { branchScheduleOn, defaultSalonPreferences: defaults } = loadTS(
  '../../../packages/contracts/index.ts',
  import.meta.url,
)

const preferences = {
  bookingWindowDays: 14,
  minimumNoticeMinutes: 30,
  slotMinutes: 30,
  depositToman: 50000,
  reminderMinutes: 1440,
  notifyOnBooking: true,
}
const location = { lat: 35.7219, lng: 51.3347 }
const closure = { start: '2028-02-29', end: '2028-03-01', title: 'تعطیلات', shifts: [] }
const morning = { start: '09:00', end: '12:00' }
const afternoon = { start: '14:30', end: '18:00' }
const special = { start: '2028-03-02', end: '2028-03-02', title: '', shifts: [morning, afternoon] }

async function photo(background) {
  const jpeg = await sharp({ create: { width: 192, height: 192, channels: 3, background } })
    .jpeg()
    .withMetadata()
    .toBuffer()
  return 'data:image/jpeg;base64,' + jpeg.toString('base64')
}

test('a special date overrides the Saturday-first weekly schedule, including both ends of a closure', () => {
  const branch = {
    hours: [[morning], [], [], [morning], [morning], [], [afternoon]],
    exceptions: [closure, special],
  }
  for (const day of [closure.start, closure.end]) {
    assert.deepEqual(branchScheduleOn(branch, day), { shifts: [], special: closure })
  }
  assert.deepEqual(branchScheduleOn(branch, special.start), { shifts: special.shifts, special })
  assert.deepEqual(branchScheduleOn(branch, '2028-03-03').shifts, [afternoon])
  assert.deepEqual(branchScheduleOn(branch, '2028-03-04').shifts, [morning])
  assert.equal(branchScheduleOn({ ...branch, hours: null }, '2028-03-04').shifts, null)
  assert.throws(() => branchScheduleOn(branch, '2027-02-29'), RangeError)
})

test('salon preferences, branch calendars and gallery on a disposable database', async (t) => {
  const base = await boot(t)
  const newOwner = ownerFactory(base)
  const admin = client(base)
  await admin.login(adminPhone)

  async function create(slug) {
    const { owner, phone, ownerName } = await newOwner()
    const salon = await owner.send('/salons', 'POST', {
      ...salonContact,
      slug,
      ownerName,
      name: 'سالن آفتاب',
    })
    const path = '/salons/' + salon.id
    const settings = path + '/settings'
    const photos = settings + '/photos'
    const branches = path + '/branches'
    const read = () => owner.send(settings)
    const update = (body, status) => owner.send(settings, 'PATCH', body, status)
    const branch = (id, body, status) => owner.send(branches + '/' + id, 'PATCH', body, status)
    const upload = (image, status) => owner.send(photos, 'POST', { image }, status)
    const remove = (image, status) => owner.send(photos, 'DELETE', { image }, status)
    return { owner, phone, salon, path, settings, photos, branches, read, update, branch, upload, remove }
  }

  await t.test('contacts and toman preferences survive unrelated edits and reject stale writes', async () => {
    const { owner, read, update, settings } = await create('preferences')
    const initial = await read()
    assert.deepEqual(initial.preferences, defaults)
    assert.equal(initial.preferences.depositToman, 0)
    assert.equal(initial.preferences.reminderMinutes, 0)
    assert.equal(initial.preferences.notifyOnBooking, false)
    assert.equal(initial.telegram, '')
    assert.equal(initial.whatsapp, '')
    const contacts = await update({ telegram: 'https://t.me/salon_۱۲/', whatsapp: '+۹۸ ۹۱۲ ۳۴۵ ۶۷۸۹' })
    assert.equal(contacts.telegram, 'salon_12')
    assert.equal(contacts.whatsapp, '09123456789')
    for (const invalid of [
      { telegram: 'bad' },
      { telegram: 'a'.repeat(33) },
      { telegram: 'bad.input' },
      { whatsapp: '02112345678' },
      { preferences },
      { previousPreferences: defaults },
      { previousPreferences: null, preferences },
      { previousPreferences: defaults, preferences: { depositToman: 50000 } },
    ])
      await update(invalid, 400)
    for (const change of [
      { bookingWindowDays: 8 },
      { minimumNoticeMinutes: 45 },
      { slotMinutes: 0 },
      { depositToman: -1 },
      { depositToman: 1.5 },
      { depositToman: 1_000_000_000 },
      { depositToman: '50000' },
      { reminderMinutes: 1 },
      { notifyOnBooking: 1 },
      { unknown: true },
    ])
      await update({ preferences: { ...preferences, ...change }, previousPreferences: defaults }, 400)
    assert.deepEqual(await read(), contacts)

    const writes = [preferences, { ...preferences, depositToman: 999_999_999 }]
    const results = await Promise.all(
      writes.map((value) =>
        owner.request(settings, 'PATCH', { preferences: value, previousPreferences: defaults }),
      ),
    )
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
    const winner = writes[results.findIndex((r) => r.status === 200)]
    await update({ telegram: 'stale', previousPreferences: defaults, preferences: defaults }, 409)
    const saved = await update({ description: 'معرفی جدید' })
    assert.deepEqual(saved.preferences, winner)
    assert.equal(saved.telegram, contacts.telegram)
    assert.equal(saved.whatsapp, contacts.whatsapp)
    const cleared = await update({
      telegram: '',
      whatsapp: '',
      previousPreferences: winner,
      preferences: defaults,
    })
    assert.equal(cleared.telegram, '')
    assert.equal(cleared.whatsapp, '')
    assert.deepEqual((await read()).preferences, defaults)
  })

  await t.test('special days are inclusive and independent of weekly hours and other branches', async () => {
    const { owner, salon, path, branches, read, branch } = await create('calendar')
    const [main] = (await read()).branches
    assert.equal(main.location, null)
    assert.deepEqual(main.exceptions, [])
    assert.equal(main.exceptionsVersion, 0)
    await admin.send('/admin' + path, 'PATCH', {
      plan: 'pro',
      months: 1,
      billingRevision: salon.billingRevision,
      requestId: randomUUID(),
    })
    const hours = [[morning], [], [], [], [], [], []]
    const exceptions = [closure, special]
    await owner.send(branches, 'POST', { name: 'شمال', exceptions, exceptionsVersion: 0 }, 400)
    const added = await owner.send(branches, 'POST', { name: 'شمال', hours, location, exceptions })
    const second = added.branches.find((b) => !b.primary)
    assert.deepEqual(second.exceptions, exceptions)
    assert.deepEqual(second.location, location)
    assert.equal(second.exceptionsVersion, 0)
    assert.deepEqual(
      added.branches.find((b) => b.primary),
      main,
    )
    for (const invalid of [
      { lat: 90.1, lng: 0 },
      { lat: 0, lng: -181 },
      { lat: '35', lng: 51 },
      { lat: 35 },
      { ...location, name: 'تهران' },
    ])
      await branch(second.id, { location: invalid }, 400)
    const excessive = Array.from({ length: 61 }, (_, i) => {
      const day = new Date(Date.UTC(2028, 0, i + 1)).toISOString().slice(0, 10)
      return { ...closure, start: day, end: day }
    })
    for (const invalid of [
      null,
      excessive,
      [special, closure],
      [closure, { ...special, start: closure.end }],
      [{ ...closure, start: '2027-02-29' }],
      [{ ...closure, start: '2028-2-28' }],
      [{ ...closure, end: '2028-02-28' }],
      [{ ...closure, title: 'x'.repeat(61) }],
      [{ ...special, shifts: [morning, { ...afternoon, start: '11:59' }] }],
      [{ ...special, shifts: [{ start: '00:00', end: '24:00' }] }],
    ])
      await branch(second.id, { exceptions: invalid, exceptionsVersion: 0 }, 400)
    await branch(second.id, { exceptions: [] }, 400)
    await branch(second.id, { exceptionsVersion: 0 }, 400)
    await branch(second.id, { exceptions: [], exceptionsVersion: '0' }, 400)
    assert.deepEqual(await read(), added)
    const fullCalendar = excessive.slice(0, 60)
    const responses = await Promise.all(
      [fullCalendar, [special]].map((exceptions) =>
        owner.request(branches + '/' + second.id, 'PATCH', { exceptions, exceptionsVersion: 0 }),
      ),
    )
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409])
    const recorded = responses[0].status === 200 ? fullCalendar : [special]
    await branch(second.id, { location: null, exceptions: [], exceptionsVersion: 0 }, 409)
    const edited = await branch(second.id, { province: 'تهران', city: 'تهران', address: 'تجریش' })
    const current = edited.branches.find((b) => b.id === second.id)
    assert.equal(current.exceptionsVersion, 1)
    assert.deepEqual(current.exceptions, recorded)
    assert.deepEqual(current.hours, hours)
    assert.deepEqual(current.location, location)
    const cleared = await branch(second.id, {
      location: null,
      exceptions: [],
      exceptionsVersion: current.exceptionsVersion,
    })
    const after = cleared.branches.find((b) => b.id === second.id)
    assert.equal(after.province, 'تهران')
    assert.equal(after.location, null)
    assert.deepEqual(after.exceptions, [])
    assert.equal(after.exceptionsVersion, 2)
    assert.deepEqual(after.hours, hours)
  })

  await t.test(
    'gallery stores normalized images and only one simultaneous upload fills the last slot',
    async () => {
      const { owner, read, update, photos, upload, remove } = await create('gallery')
      assert.deepEqual((await read()).gallery, [])
      const images = await Promise.all(
        ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'black'].map(photo),
      )
      await upload('https://example.org/image.jpg', 400)
      await update({ gallery: images }, 400)
      const first = await upload(images[0])
      const [stored] = first.gallery
      assert.match(stored, /^data:image\/webp;base64,/)
      const metadata = await sharp(Buffer.from(stored.split(',')[1], 'base64')).metadata()
      assert.equal(metadata.exif, undefined)
      await upload(images[0], 409)
      await remove(images[0], 400)
      for (const image of images.slice(1, 5)) await upload(image)
      const attempts = await Promise.all(
        images.slice(5).map((image) => owner.request(photos, 'POST', { image })),
      )
      assert.deepEqual(attempts.map((r) => r.status).sort(), [201, 409])
      const full = await update({ description: 'گالری سالن' })
      assert.equal(new Set(full.gallery).size, 6)
      const remaining = await remove(stored)
      assert.deepEqual(
        remaining.gallery,
        full.gallery.filter((image) => image !== stored),
      )
      await remove(stored, 409)
      assert.deepEqual(await read(), remaining)
      assert.equal((await upload(images[0])).gallery.length, 6)
    },
  )

  await t.test('gallery and settings respect owner, tenant hostname and suspension', async () => {
    const a = await create('mirror')
    const b = await create('second')
    const tenant = client(base, 'mirror.localhost')
    const outsider = client(base)
    await tenant.login(a.phone)
    await outsider.login('09120000002')
    const image = await photo('#9c0041')
    const before = await b.upload(image)
    const [stored] = before.gallery
    const branchId = before.branches[0].id
    const denied = async (caller, status) => {
      await caller.send(b.photos, 'POST', { image }, status)
      await caller.send(b.photos, 'DELETE', { image: stored }, status)
      await caller.send(b.settings, 'PATCH', { preferences, previousPreferences: defaults }, status)
      await caller.send(b.branches + '/' + branchId, 'PATCH', { location }, status)
    }
    for (const [caller, status] of [
      [client(base), 401],
      [admin, 403],
      [outsider, 401],
      [a.owner, 404],
      [tenant, 404],
    ]) {
      await caller.send(b.settings, 'GET', undefined, status)
      await denied(caller, status)
    }
    await a.branch(branchId, { location }, 404)
    assert.equal((await tenant.send(a.settings)).gallery.length, 0)
    assert.deepEqual(await b.read(), before)
    await admin.send('/admin' + b.path, 'PATCH', { suspended: true })
    await denied(b.owner, 403)
    assert.deepEqual((await b.read()).gallery, [stored])
  })
})

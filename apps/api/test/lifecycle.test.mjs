import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { adminPhone, boot, callback, client, invalidFullNames, ownerPhone, salonContact } from './fixture.mjs'

test('a verified phone can register a salon but has no account until the owner name and salon are saved together', async (t) => {
  const base = await boot(t)
  const admin = client(base)
  const { user: manager } = await admin.login(adminPhone)
  assert.equal(manager.isAdmin, true)
  assert.equal(manager.name, 'مدیر میرای')
  const owner = client(base, 'localhost', new Map(), { followLaunch: true })
  const phone = ownerPhone
  const otp = { phone, code: '۱۲۳۴', intent: 'setup' }
  const pending = { needsSalon: true, phone }
  const salon = { ...salonContact, slug: 'aftab', name: 'آفتاب' }
  const accounts = async () => (await admin.send('/admin')).users.filter((user) => user.phone === phone)
  await owner.send('/auth/request', 'POST', { phone, intent: 'setup' })
  await owner.send('/auth/verify', 'POST', { ...otp, code: '4321' }, 400)
  await owner.send('/me', 'GET', undefined, 401)
  const challenge = owner.copy()
  assert.deepEqual(await owner.send('/auth/verify', 'POST', { ...otp, name: 'نام قدیمی' }), pending)
  await challenge.send('/auth/verify', 'POST', otp, 400)
  assert.deepEqual(await owner.send('/auth/setup'), pending)
  assert.deepEqual(await accounts(), [])
  await owner.send('/admin', 'GET', undefined, 401)
  await owner.send('/me', 'PATCH', { name: 'سارا احمدی' }, 401)
  await owner.send('/me/avatar', 'PATCH', { avatar: null }, 401)
  await owner.send('/me', 'GET', undefined, 401, '127.0.0.1')
  await owner.send('/salons/availability/aftab', 'GET', undefined, 401, '127.0.0.1')
  assert.deepEqual(await owner.send('/salons/availability/aftab'), { status: 'available' })

  const data = { ...salon, ownerName: '  سارا   نیک‌پی  ', phone: '02112345678' }
  await owner.send('/salons', 'POST', data, 401, '127.0.0.1')
  await owner.send('/salons', 'POST', salon, 400)
  for (const name of invalidFullNames) {
    await owner.send('/salons', 'POST', { ...salon, ownerName: name }, 400)
  }
  await owner.send('/salons', 'POST', { ...data, province: '', address: '', city: 'رشت' }, 400)
  await owner.send('/salons', 'POST', { ...data, name: '' }, 400)
  await owner.send('/salons', 'POST', { ...data, phone: '1234' }, 400)
  assert.deepEqual(await accounts(), [])
  assert.deepEqual(await owner.send('/auth/setup'), pending)

  const beforeCreation = owner.copy()
  const created = await owner.send('/salons', 'POST', data)
  const { user, salons } = await owner.send('/me')
  assert.equal(user.phone, phone)
  assert.equal(user.name, 'سارا نیک‌پی')
  assert.equal(salons.length, 1)
  assert.equal(salons[0].id, created.id)
  assert.equal(created.phone, data.phone)
  assert.equal(created.name, salon.name)
  const records = await accounts()
  assert.equal(records.length, 1)
  assert.equal(records[0].id, user.id)
  assert.equal(records[0].name, user.name)
  await beforeCreation.send('/me', 'GET', undefined, 401)
  await beforeCreation.send('/salons', 'POST', { ...data, slug: 'another' }, 401)

  // Another login must not replace the name collected by the salon form.
  for (const name of [undefined, 'ناقص']) {
    const returning = client(base, 'aftab.localhost')
    const loggedIn = await returning.send('/auth/login', 'POST', {
      phone,
      password: salonContact.password,
      name,
    })
    assert.equal(loggedIn.user.id, user.id)
    assert.equal(loggedIn.user.name, user.name)
  }
  for (const name of invalidFullNames) await owner.send('/me', 'PATCH', { name }, 400)
  assert.equal((await owner.send('/me')).user.name, user.name)
  const updated = await owner.send('/me', 'PATCH', { name: 'Mary-Jane O’Connor' })
  assert.equal(updated.user.name, 'Mary-Jane O’Connor')
  assert.equal((await accounts())[0].name, updated.user.name)
})

test('logging out cancels a pending registration without creating an account', async (t) => {
  const base = await boot(t)
  const guest = client(base)
  assert.deepEqual(await guest.login(ownerPhone), { needsSalon: true, phone: ownerPhone })
  const previous = guest.copy()
  await guest.send('/auth/logout', 'POST', { intent: 'setup' })
  await guest.send('/me', 'GET', undefined, 401)
  await previous.send('/auth/setup', 'GET', undefined, 401)
  await previous.send('/salons', 'POST', { slug: 'yas', name: 'سالن یاس', ownerName: 'سارا کریمی' }, 401)
  assert.deepEqual(await guest.login(ownerPhone), { needsSalon: true, phone: ownerPhone })
})

test('profile photos are private to the account, normalized and removable', async (t) => {
  const base = await boot(t)
  const owner = client(base, 'localhost', new Map(), { followLaunch: true })
  const admin = client(base)
  const update = (avatar, status) => owner.send('/me/avatar', 'PATCH', { avatar }, status)
  const prefix = 'data:image/jpeg;base64,'
  const jpeg = async (width) => {
    const image = sharp({ create: { width, height: 192, channels: 3, background: '#9c0041' } })
    return prefix + (await image.jpeg().withMetadata().toBuffer()).toString('base64')
  }
  await update(null, 401)
  await owner.login(ownerPhone)
  await owner.send('/salons', 'POST', {
    ...salonContact,
    name: 'سالن رز',
    slug: 'rose',
    ownerName: 'سارا کریمی',
  })
  assert.equal((await owner.send('/me')).user.avatar, null)
  await update(await jpeg(192))
  const { avatar } = (await owner.send('/me')).user
  assert.match(avatar, /^data:image\/webp;base64,/)
  const photo = await sharp(Buffer.from(avatar.split(',')[1], 'base64')).metadata()
  assert.equal(photo.width, 192)
  assert.equal(photo.height, 192)
  assert.equal(photo.exif, undefined)
  for (const invalid of [
    undefined,
    '',
    'https://example.com/avatar',
    prefix + '/9j/AAAA',
    prefix + 'A'.repeat(30_000),
    await jpeg(191),
  ]) {
    await update(invalid, 400)
  }
  assert.equal((await client(base, 'rose.localhost').login(ownerPhone)).user.avatar, avatar)
  assert.equal((await admin.login(adminPhone)).user.avatar, null)
  assert.ok((await admin.send('/admin')).users.every((user) => !('avatar' in user)))
  await admin.send('/me/avatar', 'PATCH', { avatar: null })
  assert.equal((await owner.send('/me', 'PATCH', { name: 'مالک سالن' })).user.avatar, avatar)
  await update(null)
  assert.equal((await owner.send('/me')).user.avatar, null)
})

test('owner, tenant, admin and public contact flows on a disposable database', async (t) => {
  const base = await boot(t)
  const a = client(base, 'localhost', new Map(), { followLaunch: true }),
    b = client(base, 'localhost', new Map(), { followLaunch: true }),
    c = client(base, 'localhost', new Map(), { followLaunch: true }),
    admin = client(base)
  const availability = '/salons/availability/'
  await a.send(availability + 'rose', 'GET', undefined, 401)
  assert.deepEqual(await a.login('۰۹۱۲۰۰۰۰۰۰۱'), { needsSalon: true, phone: ownerPhone })
  await a.send('/auth/verify', 'POST', { phone: ownerPhone, code: '1234', intent: 'setup' }, 400)
  assert.deepEqual(await a.send(availability + 'rose'), { status: 'available' })
  assert.deepEqual(await a.send(availability + 'ADMIN'), { status: 'reserved' })
  await a.send('/salons', 'POST', { ownerName: 'مالک سالن', name: 'سالن رز', slug: 'Admin' }, 409)
  for (const invalid of ['ab', 'rose-', '-rose', 'ro_se', 'a'.repeat(41)]) {
    await a.send(availability + invalid, 'GET', undefined, 400)
  }
  const salon = await a.send('/salons', 'POST', {
    ...salonContact,
    ownerName: 'مالک سالن',
    name: 'سالن رز',
    slug: 'rose',
  })
  const first = await a.send('/me')
  assert.equal(first.user.phone, ownerPhone)
  assert.equal(first.user.name, 'مالک سالن')
  const path = '/salons/' + salon.id
  const another = { ...salonContact, ownerName: 'ملیکا نوری', name: 'سالن دوم', slug: 'rose-two' }
  await a.send(availability + another.slug, 'GET', undefined, 403)
  await a.send('/salons', 'POST', another, 403)
  assert.deepEqual(
    (await a.send('/me')).salons.map((s) => s.id),
    [salon.id],
  )
  await a.send('/admin', 'GET', undefined, 403)
  await b.login('09120000002')
  assert.deepEqual(await b.send(availability + 'ROSE'), { status: 'taken' })
  await b.send(
    '/salons',
    'POST',
    { ...salonContact, ownerName: 'درسا حسینی', name: 'سالن دیگر', slug: 'rose' },
    409,
  )
  assert.deepEqual(await b.send(availability + 'rose-3'), { status: 'available' })
  const other = await b.send('/salons', 'POST', {
    ...salonContact,
    ownerName: 'درسا حسینی',
    name: 'سالن دیگر',
    slug: 'Rose-۳',
  })
  assert.equal(other.slug, 'rose-3')
  await c.login('09120000003')
  assert.deepEqual(await c.send(availability + 'Rose-۳'), { status: 'taken' })
  await c.send('/salons', 'POST', { ...another, slug: 'rose-3' }, 409)
  await b.send(path + '/payments', 'GET', undefined, 404)
  await b.send(path, 'PATCH', { name: 'سالن دیگر' }, 404)

  const tenant = client(base, 'rose.localhost')
  const restricted = await tenant.login(ownerPhone)
  assert.equal(restricted.tenantId, salon.id)
  assert.deepEqual(
    restricted.salons.map((s) => s.id),
    [salon.id],
  )
  await tenant.send('/salons', 'POST', { ownerName: 'مهسا هاشمی', name: 'سالن جدید', slug: 'extra' }, 403)
  await tenant.send(availability + 'extra', 'GET', undefined, 403)
  await tenant.send('/me', 'GET', undefined, 401, 'localhost')
  await tenant.send('/admin', 'GET', undefined, 403)

  const domain = 'salon.example.com'
  await a.send(path + '/domain', 'POST', { domain }, 403)
  const sms = path + '/sms'
  assert.equal((await a.send(sms)).total, 0)
  const topUp = { quantity: 40, unitPrice: 300, amount: 1, requestId: randomUUID() }
  await b.send(sms, 'GET', undefined, 404)
  const walletTopUp = { ...topUp, method: 'wallet' }
  await b.send(sms + '/top-up', 'POST', walletTopUp, 404)
  await b.send(sms + '/checkout', 'POST', topUp, 404)
  await tenant.send('/salons/' + other.id + '/sms', 'GET', undefined, 404)
  await a.send(sms + '/top-up', 'POST', topUp, 400)
  await a.send(sms + '/top-up', 'POST', { ...topUp, method: 'test' }, 400)
  const [order, replayed] = await Promise.all([
    a.send(sms + '/checkout', 'POST', topUp),
    tenant.send(sms + '/checkout', 'POST', topUp),
  ])
  assert.deepEqual(order, replayed)
  await tenant.send(sms + '/top-up', 'POST', walletTopUp, 409)
  const smsReturn = callback(order)
  await b.send(sms + '/verify', 'POST', smsReturn, 404)
  await a.send(sms + '/verify', 'POST', { ...smsReturn, authority: 'S' + '9'.repeat(35) }, 409)
  assert.equal((await a.send(sms)).paid, 0)
  const [settled, repeated] = await Promise.all([
    a.send(sms + '/verify', 'POST', smsReturn),
    tenant.send(sms + '/verify', 'POST', smsReturn),
  ])
  assert.equal(settled.status, 'paid')
  assert.deepEqual(settled, repeated)
  assert.equal((await a.send(sms + '/checkout', 'POST', topUp)).status, 'paid')
  await tenant.send(sms + '/checkout', 'POST', { ...topUp, quantity: 41 }, 409)
  await tenant.send(sms + '/top-up', 'POST', walletTopUp, 409)
  const charged = await a.send(sms)
  assert.equal(charged.paid, 40)
  assert.equal(charged.payments.length, 1)
  assert.equal(charged.payments[0].amount, 12_000)
  assert.equal(charged.payments[0].source, 'zarinpal_sandbox')
  assert.match(charged.payments[0].refId, /^\d+$/)
  assert.deepEqual(await a.send(path + '/payments'), [])
  await a.send(sms + '/send', 'POST', {}, 404)
  const quote = await a.send(path + '/subscription/quote', 'POST', { plan: 'pro', months: 1 })
  const purchase = { plan: 'pro', months: 1, requestId: randomUUID(), quoteId: quote.id }
  const [checkout, retry] = await Promise.all([
    a.send(path + '/subscribe', 'POST', purchase),
    a.send(path + '/subscribe', 'POST', purchase),
  ])
  assert.deepEqual(checkout, retry)
  assert.deepEqual(await a.send(path + '/payments'), [])
  assert.equal((await tenant.send(sms + '/balance')).free, 0)
  await a.send(path + '/domain', 'POST', { domain }, 403)
  const verify = path + '/subscription/verify'
  const returned = callback(checkout)
  await client(base).send(verify, 'POST', returned, 401)
  await b.send(verify, 'POST', returned, 404)
  await b.send('/salons/' + other.id + '/subscription/verify', 'POST', returned, 404)
  await a.send('/salons/' + other.id + '/subscription/verify', 'POST', returned, 404)
  await a.send(verify, 'POST', { ...returned, checkoutId: randomUUID() }, 404)
  await a.send(verify, 'POST', { ...returned, authority: '' }, 400)
  await a.send(verify, 'POST', { ...returned, status: 'invalid' }, 400)
  await a.send(verify, 'POST', { ...returned, authority: 'S' + '9'.repeat(35) }, 409)
  const [confirmed, duplicate] = await Promise.all([
    a.send(verify, 'POST', returned),
    tenant.send(verify, 'POST', returned),
  ])
  assert.equal(confirmed.status, 'paid')
  assert.deepEqual(confirmed.receipt, duplicate.receipt)
  assert.equal(confirmed.receipt.paid, 3_990_000)
  assert.equal(confirmed.receipt.plan, 'pro')
  assert.equal(confirmed.receipt.salonName, salon.name)
  assert.match(confirmed.receipt.refId, /^\d+$/)
  const { salon: paid } = confirmed
  const summary = await tenant.send(sms + '/balance')
  assert.equal(summary.total, 340)
  assert.equal(summary.free, 300)
  assert.equal(summary.resetAt, paid.expiresAt)
  assert.deepEqual(summary.payments, [])
  assert.deepEqual((await a.send(sms)).payments, charged.payments)
  const history = await a.send(path + '/payments')
  assert.equal(history.length, 1)
  assert.equal(history[0].amount, 3990000)
  assert.equal(history[0].source, 'zarinpal_sandbox')
  assert.equal(history[0].refId, confirmed.receipt.refId)
  assert.equal(history[0].startsAt, confirmed.receipt.startsAt)
  assert.equal(history[0].expiresAt, confirmed.receipt.expiresAt)
  await a.send(path + '/subscribe', 'POST', { ...purchase, months: 3 }, 409)
  const renewal = await a.send(path + '/subscription/quote', 'POST', { plan: 'pro', months: 3 })
  const renewCheckout = await a.send(path + '/subscribe', 'POST', {
    ...purchase,
    quoteId: renewal.id,
    months: 3,
    requestId: randomUUID(),
  })
  const { salon: next } = await a.send(verify, 'POST', callback(renewCheckout))
  assert.ok(new Date(next.expiresAt) > new Date(paid.expiresAt))
  assert.deepEqual((await a.send(verify, 'POST', returned)).receipt, confirmed.receipt)
  assert.equal((await a.send(path + '/payments'))[0].amount, 11_970_000)
  await a.send(path + '/domain', 'POST', { domain: 'admin.getmiray.ir' }, 400)
  await a.send(path + '/domain', 'POST', { domain })
  const custom = client(base, domain)
  await custom.send('/auth/request', 'POST', { phone: ownerPhone }, 404)

  await a.send(path + '/tickets', 'GET', undefined, 404)
  await a.send(path + '/tickets', 'POST', { message: 'درخواست' }, 404)
  const { id: demo } = await b.send('/demos', 'POST', {
    name: 'مریم',
    phone: ownerPhone,
    salonName: 'سالن مریم',
    time: 'صبح',
  })
  const { id: contact } = await client(base).send('/contact', 'POST', {
    name: 'مریم',
    phone: ownerPhone,
    message: 'راهنمایی',
  })
  const session = await admin.login(adminPhone)
  assert.equal(session.user.isAdmin, true)
  assert.deepEqual(session.salons, [])
  await admin.send(availability + 'admin-salon', 'GET', undefined, 401)
  await admin.send(
    '/salons',
    'POST',
    { ownerName: 'مدیر میرای', name: 'سالن مدیر', slug: 'admin-salon', ownerId: first.user.id },
    401,
  )
  await admin.send(path, 'PATCH', { name: 'تغییر از پنل مالک' }, 403)
  await admin.send(path + '/subscription/quote', 'POST', { plan: 'pro', months: 1 }, 403)
  await admin.send(verify, 'POST', returned, 403)
  await admin.send(sms + '/top-up', 'POST', walletTopUp, 403)
  await admin.send(sms + '/checkout', 'POST', topUp, 403)
  await admin.send(sms + '/verify', 'POST', smsReturn, 403)
  await admin.send('/me', 'PATCH', { name: 'مدیر میرای' })
  assert.equal((await admin.send('/me')).user.name, 'مدیر میرای')
  assert.deepEqual(await c.send(availability + 'admin-salon'), { status: 'available' })
  const tenantAdmin = client(base, 'rose.localhost')
  await tenantAdmin.send('/auth/login', 'POST', { phone: adminPhone, password: salonContact.password }, 403)
  await tenantAdmin.send('/me', 'GET', undefined, 401)
  const overview = await admin.send('/admin')
  assert.ok(overview.salons.every((s) => !s.owner.isAdmin))
  assert.deepEqual(overview.smsPayments, charged.payments)
  assert.equal(overview.tickets.length, 1)
  assert.equal(overview.tickets[0].id, contact)
  assert.equal(overview.tickets[0].salonId, null)
  assert.equal(overview.tickets[0].message, 'راهنمایی')
  assert.equal(overview.payments.find((payment) => payment.months === 3).amount, 11_970_000)
  assert.equal(overview.salons.find((s) => s.id === salon.id).owner.phone, ownerPhone)
  await admin.send('/admin/demos/' + demo, 'PATCH', { done: true })
  const note = { reply: 'با کاربر تماس گرفتیم.' }
  await a.send('/admin/tickets/' + contact, 'PATCH', note, 403)
  await admin.send('/admin/tickets/' + contact, 'PATCH', note)
  assert.equal((await admin.send('/admin')).tickets[0].reply, note.reply)
  const guide = { domain, domainStatus: 'pending', domainNote: 'راهنمای اتصال' }
  await admin.send('/admin' + path, 'PATCH', guide)
  assert.equal((await a.send('/me')).salons.find((s) => s.id === salon.id).domainNote, guide.domainNote)
  await custom.send('/auth/request', 'POST', { phone: ownerPhone }, 404)
  await admin.send('/admin' + path, 'PATCH', { domain, domainStatus: 'active', domainNote: '' })
  await a.send(path + '/domain', 'DELETE', { domain, domainStatus: 'pending' }, 409)
  await a.send(path + '/domain', 'DELETE', { domain: 'old.example.com', domainStatus: 'active' }, 409)
  await admin.send('/admin' + path, 'PATCH', guide, 409)
  assert.equal((await custom.login(ownerPhone)).tenantId, salon.id)
  await admin.send('/admin' + path, 'PATCH', { suspended: true })
  assert.deepEqual(await c.send(availability + 'rose'), { status: 'taken' })
  await a.send('/salons', 'POST', another, 403)
  await custom.send('/me', 'GET', undefined, 404)
  await a.send(path + '/subscribe', 'POST', { ...purchase, requestId: randomUUID() }, 403)
  await admin.send('/admin' + path, 'PATCH', { suspended: false })
  const latest = (await admin.send('/admin')).salons.find((s) => s.id === salon.id)
  const changed = await admin.send('/admin' + path, 'PATCH', {
    billingRevision: latest.billingRevision,
    plan: 'base',
    months: 1,
    requestId: randomUUID(),
  })
  assert.ok(new Date(changed.expiresAt) > new Date(next.expiresAt))
  await custom.send('/me', 'GET', undefined, 404)
  assert.equal((await a.send(path + '/payments'))[0].amount, 0)
  assert.equal((await a.send(path + '/domain', 'DELETE')).domain, null)
  assert.deepEqual(await c.send(availability + another.slug), { status: 'available' })
  const third = await c.send('/salons', 'POST', another)
  const exportPath = '/salons/' + third.id + '/payments/export'
  await a.send(path + '/payments/export', 'GET', undefined, 403)
  await admin.send('/admin/salons/' + third.id, 'PATCH', {
    billingRevision: third.billingRevision,
    plan: 'infinite',
    months: 1,
    requestId: randomUUID(),
  })
  await client(base).send(exportPath, 'GET', undefined, 401)
  await b.send(exportPath, 'GET', undefined, 404)
  await tenant.send(exportPath, 'GET', undefined, 404)
  await a.send(exportPath, 'GET', undefined, 404)
  const report = await c.raw(exportPath)
  assert.equal(report.status, 200)
  assert.equal(
    report.headers.get('content-type'),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  assert.match(
    report.headers.get('content-disposition'),
    /^attachment; filename="miray-subscriptions-\d{4}-\d{2}-\d{2}\.xlsx"$/,
  )
  assert.match(report.headers.get('cache-control'), /no-store/)
  assert.equal(
    Buffer.from(await report.arrayBuffer())
      .subarray(0, 4)
      .toString('hex'),
    '504b0304',
  )
  await a.send('/auth/logout', 'POST')
  await a.send('/me', 'GET', undefined, 401)
})

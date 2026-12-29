import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { adminPhone, boot, callback, client, invalidFullNames, ownerPhone } from './fixture.mjs'

test('registration waits for a valid full name without consuming the OTP or leaving a blank account', async (t) => {
  const base = await boot(t)
  const admin = client(base)
  await admin.login(adminPhone)
  const owner = client(base)
  const phone = ownerPhone
  const otp = { phone, code: '۱۲۳۴' }
  const accounts = async (mobile = phone) =>
    (await admin.send('/admin')).users.filter((user) => user.phone === mobile)
  const register = (name, status) => owner.send('/auth/verify', 'POST', { ...otp, name }, status)
  await owner.send('/auth/request', 'POST', { phone })
  await owner.send('/auth/verify', 'POST', { phone, code: '4321', name: 'نگار رضایی' }, 400)
  assert.deepEqual(await register(), { needsName: true })
  await owner.send('/me', 'GET', undefined, 401)
  assert.deepEqual(await accounts(), [])
  for (const [index, name] of invalidFullNames.entries()) {
    const rejected = client(base)
    const incomplete = { phone: '0912123' + String(index).padStart(4, '0'), code: '1234' }
    await rejected.send('/auth/request', 'POST', { phone: incomplete.phone })
    await rejected.send('/auth/verify', 'POST', { ...incomplete, name }, 400)
    await rejected.send('/me', 'GET', undefined, 401)
    assert.deepEqual(await accounts(incomplete.phone), [])
    assert.deepEqual(await rejected.send('/auth/verify', 'POST', incomplete), { needsName: true })
  }

  // An independent tab may still be on the registration step when the first tab finishes.
  const second = client(base)
  await second.send('/auth/request', 'POST', { phone })
  assert.deepEqual(await second.send('/auth/verify', 'POST', otp), { needsName: true })
  const { user } = await register('  سارا   نیک‌پی  ')
  assert.equal(user.name, 'سارا نیک‌پی')
  await register('شبنم شریفی', 400)
  const other = await second.send('/auth/verify', 'POST', { ...otp, name: 'شبنم شریفی' })
  assert.equal(other.user.id, user.id)
  assert.equal(other.user.name, user.name)
  assert.equal((await accounts()).length, 1)
  for (const name of [undefined, 'ناقص']) {
    const returning = client(base)
    await returning.send('/auth/request', 'POST', { phone })
    const loggedIn = await returning.send('/auth/verify', 'POST', { ...otp, name })
    assert.equal(loggedIn.user.name, user.name)
  }

  const salon = { slug: 'aftab', name: 'آفتاب' }
  await owner.send('/salons', 'POST', salon, 400)
  for (const name of invalidFullNames) {
    await owner.send('/me', 'PATCH', { name }, 400)
    await owner.send('/salons', 'POST', { ...salon, ownerName: name }, 400)
  }
  const before = await owner.send('/me')
  assert.equal(before.user.name, user.name)
  assert.deepEqual(before.salons, [])
  const updated = await owner.send('/me', 'PATCH', { name: 'Mary-Jane O’Connor' })
  assert.equal(updated.user.name, 'Mary-Jane O’Connor')
  const created = await owner.send('/salons', 'POST', { ...salon, ownerName: '  مهسا   سادات حسینی ' })
  assert.equal(created.name, salon.name)
  assert.equal((await second.send('/me')).user.name, 'مهسا سادات حسینی')
  assert.equal((await accounts())[0].name, 'مهسا سادات حسینی')
})

test('profile photos are private to the account, normalized and removable', async (t) => {
  const base = await boot(t)
  const owner = client(base)
  const admin = client(base)
  const update = (avatar, status) => owner.send('/me/avatar', 'PATCH', { avatar }, status)
  const prefix = 'data:image/jpeg;base64,'
  const jpeg = async (width) => {
    const image = sharp({ create: { width, height: 192, channels: 3, background: '#9c0041' } })
    return prefix + (await image.jpeg().withMetadata().toBuffer()).toString('base64')
  }
  await update(null, 401)
  assert.equal((await owner.login(ownerPhone)).user.avatar, null)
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
  assert.equal((await client(base).login(ownerPhone)).user.avatar, avatar)
  assert.equal((await admin.login(adminPhone)).user.avatar, null)
  assert.ok((await admin.send('/admin')).users.every((user) => !('avatar' in user)))
  await admin.send('/me/avatar', 'PATCH', { avatar: null })
  assert.equal((await owner.send('/me', 'PATCH', { name: 'مالک سالن' })).user.avatar, avatar)
  await update(null)
  assert.equal((await owner.send('/me')).user.avatar, null)
})

test('owner, tenant, admin and public contact flows on a disposable database', async (t) => {
  const base = await boot(t)
  const a = client(base),
    b = client(base),
    c = client(base),
    admin = client(base)
  const availability = '/salons/availability/'
  await a.send(availability + 'rose', 'GET', undefined, 401)
  const first = await a.login('۰۹۱۲۰۰۰۰۰۰۱')
  assert.equal(first.user.phone, ownerPhone)
  await a.send('/auth/verify', 'POST', { phone: ownerPhone, code: '1234' }, 400)
  await a.send('/me', 'PATCH', { name: 'مالک سالن' })
  assert.equal((await a.send('/me')).user.name, 'مالک سالن')
  assert.deepEqual(await a.send(availability + 'rose'), { status: 'available' })
  assert.deepEqual(await a.send(availability + 'ADMIN'), { status: 'reserved' })
  await a.send('/salons', 'POST', { ownerName: 'مالک سالن', name: 'سالن رز', slug: 'Admin' }, 409)
  for (const invalid of ['ab', 'rose-', '-rose', 'ro_se', 'a'.repeat(41)]) {
    await a.send(availability + invalid, 'GET', undefined, 400)
  }
  const salon = await a.send('/salons', 'POST', { ownerName: 'مالک سالن', name: 'سالن رز', slug: 'rose' })
  const path = '/salons/' + salon.id
  const another = { ownerName: 'ملیکا نوری', name: 'سالن دوم', slug: 'rose-two' }
  const blocked = await a.send(availability + another.slug, 'GET', undefined, 409)
  assert.equal(blocked.code, 'SALON_ALREADY_OWNED')
  assert.equal((await a.send('/salons', 'POST', another, 409)).code, blocked.code)
  assert.deepEqual(
    (await a.send('/me')).salons.map((s) => s.id),
    [salon.id],
  )
  await a.send('/admin', 'GET', undefined, 403)
  await b.login('09120000002')
  assert.deepEqual(await b.send(availability + 'ROSE'), { status: 'taken' })
  await b.send('/salons', 'POST', { ownerName: 'درسا حسینی', name: 'سالن دیگر', slug: 'rose' }, 409)
  assert.deepEqual(await b.send(availability + 'rose-3'), { status: 'available' })
  const other = await b.send('/salons', 'POST', {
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
  await admin.send(availability + 'admin-salon', 'GET', undefined, 403)
  await admin.send(
    '/salons',
    'POST',
    { ownerName: 'مدیر میرای', name: 'سالن مدیر', slug: 'admin-salon', ownerId: first.user.id },
    403,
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
  await tenantAdmin.send('/auth/request', 'POST', { phone: adminPhone })
  await tenantAdmin.send('/auth/verify', 'POST', { phone: adminPhone, code: '1234' }, 403)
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
  assert.equal((await a.send('/salons', 'POST', another, 409)).code, blocked.code)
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

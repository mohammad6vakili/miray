import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { adminPhone, boot, callback, client, ownerPhone, salonContact } from './fixture.mjs'

test('tenant login, overlapping subscription and domain updates, and admin follow-up', async (t) => {
  const base = await boot(t)
  const admin = client(base)
  const owner = client(base, 'localhost', new Map(), { followLaunch: true })
  await admin.login(adminPhone)
  await owner.login(ownerPhone)
  const salon = await owner.send('/salons', 'POST', {
    ...salonContact,
    ownerName: 'نگار رضایی',
    name: 'سالن نسترن',
    slug: 'nastaran',
  })
  const path = '/salons/' + salon.id

  await t.test(
    'a code stays on its original hostname and a denied salon login creates no account',
    async () => {
      const tenant = client(base, 'nastaran.localhost')
      const unknown = '09127777777'
      await tenant.send('/auth/request', 'POST', { phone: unknown }, 403)
      const proof = {
        phone: unknown,
        code: '1234',
        intent: 'customer',
        name: 'لاله میرزایی',
        password: salonContact.password,
      }
      await tenant.send('/auth/start', 'POST', { phone: unknown, intent: 'customer' })
      await tenant.send('/auth/verify', 'POST', { ...proof, intent: 'setup' }, 400, 'localhost')
      await tenant.send('/auth/verify', 'POST', { ...proof, intent: 'workspace' }, 403)
      await tenant.send('/me', 'GET', undefined, 401)
      assert.ok(!(await admin.send('/admin')).users.some((u) => u.phone === unknown))
    },
  )

  async function checkout() {
    const selection = { plan: 'pro', months: 1 }
    const quote = await owner.send(path + '/subscription/quote', 'POST', selection)
    return callback(
      await owner.send(path + '/subscribe', 'POST', {
        ...selection,
        quoteId: quote.id,
        requestId: randomUUID(),
      }),
    )
  }
  const verify = (data) => owner.send(path + '/subscription/verify', 'POST', data)
  const purchase = await verify(await checkout())
  assert.equal(purchase.status, 'paid')

  await t.test('domain activation and removal never block a paid renewal', async () => {
    const renewal = await checkout()
    const domain = 'salon1.example.org'
    await owner.send(path + '/domain', 'POST', { domain: 'salon۱.example.org' })
    await admin.send('/admin' + path, 'PATCH', { domain, domainStatus: 'active' })
    const next = await verify(renewal)
    assert.equal(next.status, 'paid')
    assert.equal(next.salon.domain, domain)
    assert.equal(next.salon.domainStatus, 'active')
    const second = await checkout()
    await owner.send(path + '/domain', 'DELETE', { domain, domainStatus: 'active' })
    const latest = await verify(second)
    assert.equal(latest.status, 'paid')
    assert.equal(latest.salon.domain, null)
    assert.equal((await owner.send(path + '/payments')).length, 3)
  })

  await t.test(
    'a verified conflict is traceable by reference without including pending orders or changing the plan',
    async () => {
      const late = await checkout()
      const { salons } = await owner.send('/me')
      await admin.send('/admin' + path, 'PATCH', {
        billingRevision: salons[0].billingRevision,
        plan: 'pro',
        months: 1,
        requestId: randomUUID(),
      })
      await checkout()
      assert.deepEqual((await admin.send('/admin')).paymentReviews, [])
      const result = await verify(late)
      assert.equal(result.status, 'review')
      const { payments, paymentReviews } = await admin.send('/admin')
      assert.equal(paymentReviews.length, 1)
      const [review] = paymentReviews
      assert.equal(review.refId, result.refId)
      assert.equal(review.salonId, salon.id)
      assert.equal(review.amount, 3990000)
      assert.equal(review.action, 'renew')
      assert.equal('authority' in review, false)
      assert.equal(payments.length, 4)
      assert.equal((await owner.send(path + '/payments')).length, 4)
      await owner.send('/admin', 'GET', undefined, 403)
    },
  )

  await t.test('a stale second tab cannot silently overwrite a completed contact note', async () => {
    const { id } = await owner.send('/contact', 'POST', { phone: ownerPhone, name: 'بهار', message: 'سلام' })
    const notePath = '/admin/tickets/' + id
    await admin.send(notePath, 'PATCH', { reply: 'تماس گرفته شد' })
    await admin.send(notePath, 'PATCH', { reply: 'تماس گرفته شد' })
    await admin.send(notePath, 'PATCH', { reply: 'یادداشت دیگر' }, 409)
    assert.equal((await admin.send('/admin')).tickets[0].reply, 'تماس گرفته شد')
  })
})

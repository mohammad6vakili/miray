import { test } from 'node:test'
import { buffer } from 'node:stream/consumers'
import ExcelJS from 'exceljs'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { adminPhone, callback } from './fixture.mjs'
import { orders } from './zarinpal.mjs'

process.env.TSX_TSCONFIG_PATH = fileURLToPath(new URL('../tsconfig.json', import.meta.url))
const { require: loadTS } = await import('tsx/cjs/api')
process.env.NODE_ENV = 'test'
process.env.MIRAY_ADMIN_PHONE = adminPhone
process.env.DATABASE_URL = ''
const { Database } = loadTS('../src/database.ts', import.meta.url)
const { Subscriptions } = loadTS('../src/subscriptions.ts', import.meta.url)
const { Access } = loadTS('../src/access.ts', import.meta.url)
const { calculateQuote, periodEnd } = loadTS('../src/billing.ts', import.meta.url)
const { plans, planTotal, includesFeature, hasFeature, recommendPlan, withinLimit, subscriptionAction } =
  loadTS('../../../packages/contracts/index.ts', import.meta.url)

test('pricing catalog separates advertised features, live access, capacity and active time', () => {
  assert.equal(recommendPlan(5, 1, []), 'base')
  assert.equal(recommendPlan(6, 1, []), 'pro')
  assert.equal(recommendPlan(1, 2, []), 'pro')
  assert.equal(recommendPlan(1, 1, ['domain']), 'pro')
  assert.equal(recommendPlan(20, 3, ['shop']), 'pro')
  assert.equal(recommendPlan(21, 1, []), 'infinite')
  assert.equal(recommendPlan(1, 4, []), 'infinite')
  assert.equal(recommendPlan(1, 1, ['academy']), 'infinite')
  assert.equal(recommendPlan(1, 1, ['billingExport']), 'infinite')
  assert.equal(withinLimit('infinite', 'providers', -1), false)
  assert.equal(withinLimit('infinite', 'providers', 10_000), true)
  assert.throws(() => planTotal('pro', 2))
  assert.equal(planTotal('infinite', 12), 71_880_000)
  const until = new Date(2000).toISOString()
  for (const [i, p] of plans.entries()) {
    const s = { plan: p.id, expiresAt: until, suspended: false }
    for (const [j, t] of plans.entries()) {
      assert.equal(subscriptionAction(s, t.id, 0), j === i ? 'renew' : j > i ? 'upgrade' : 'downgrade')
      assert.equal(subscriptionAction(s, t.id, 2000), 'purchase')
    }
    assert.equal(hasFeature(s, 'domain', 0), i > 0)
    assert.equal(hasFeature(s, 'billingExport', 0), i === 2)
    assert.equal(hasFeature(s, 'domain', 2000), false)
    assert.equal(hasFeature({ ...s, suspended: true }, 'domain', 0), false)
    assert.equal(includesFeature(p.id, 'booking'), true)
    assert.equal(hasFeature(s, 'booking', 0), false)
  }
})

test('transactional reviews, prorated upgrades, deferred changes, credit and tenant boundaries', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'miray-billing-'))
  process.env.MIRAY_DATA_DIR = dir
  const db = new Database()
  t.after(async () => {
    await db.onModuleDestroy()
    await rm(dir, { recursive: true, force: true })
  })
  await db.onModuleInit()
  const access = new Access(db)
  const service = new Subscriptions(db)
  const q = db.scoped({ admin: true })
  const [a, b, admin] = await q(
    "INSERT INTO users(phone,name) VALUES ('09121111111','سارا اسدی'),('09122222222','نرگس قدیری'),($1,'مدیر میرای') RETURNING id,phone,name",
    [adminPhone],
  )
  const [{ id: s }, { id: other }] = await q(
    "INSERT INTO salons(owner_id,name,slug) VALUES ($1,'Salon','studio'),($2,'Other','other') RETURNING id",
    [a.id, b.id],
  )
  const review = (plan, months) => service.quote(s, a.id, { plan, months, amount: 1, creditUsed: 1000 })
  const origin = 'http://studio.localhost:3000'
  const purchase = (quote, key = quote.id) => ({
    ...quote,
    quoteId: quote.id,
    requestId: key,
    amount: 1,
    due: 1,
  })
  const checkout = (quote, key) => service.checkout(s, a.id, purchase(quote, key), origin)
  const verify = (request) => service.verify(s, a.id, request)
  const commit = async (quote, key) => {
    const start = await checkout(quote, key)
    const request = quote.due ? callback(start) : null
    const order = request && orders.get(request.authority)
    if (order) assert.equal(order.amount, quote.due * 10)
    const result = request ? await verify(request) : start
    assert.equal(result.status, 'paid')
    assert.equal(result.receipt.refId, order ? String(order.refId) : null)
    assert.equal(result.receipt.paid, quote.due)
    assert.equal(result.receipt.creditUsed, quote.creditUsed)
    assert.equal(result.receipt.action, quote.action)
    assert.equal(result.receipt.plan, quote.plan)
    return result.salon
  }
  const status = (code) => (err) => err.status === code
  const me = async () => (await access.describe(a, s)).salons[0]
  const custom = () => access.tenant({ get: () => 'studio.example.com' })
  assert.equal(await periodEnd(q, '2028-01-31T08:00:00Z', 1), '2028-02-29T08:00:00.000Z')
  assert.equal(await periodEnd(q, '2027-01-30T21:00:00Z', 1), '2027-02-27T21:00:00.000Z')
  for (const invalid of [2, -3, 1.5, '1', 100]) await assert.rejects(review('pro', invalid), status(400))
  await assert.rejects(review('invalid', 1), status(400))
  await assert.rejects(service.quote(s, b.id, { plan: 'base', months: 1 }), status(404))
  await q("UPDATE salons SET plan='pro',expires_at=now()-interval '1 second' WHERE id=$1", [other])
  const restart = await service.quote(other, b.id, { plan: 'base', months: 3 })
  assert.equal(restart.action, 'purchase')
  assert.equal(restart.previousPlan, null)
  assert.equal(restart.due, 5_970_000)
  await t.test(
    'a verified payment after an administrative grant goes to review without overwriting it',
    async () => {
      const start = await service.checkout(other, b.id, purchase(restart), origin)
      const returned = callback(start)
      const { billingRevision } = (await access.describe(b, other)).salons[0]
      const grant = await service.subscribe(
        other,
        admin.id,
        { plan: 'infinite', months: 1, billingRevision, requestId: randomUUID() },
        'admin',
      )
      const late = await service.verify(other, b.id, returned)
      assert.equal(late.status, 'review')
      assert.equal(late.refId, String(orders.get(returned.authority).refId))
      assert.deepEqual(await service.verify(other, b.id, returned), late)
      const [salon] = (await access.describe(b, other)).salons
      assert.equal(salon.plan, 'infinite')
      assert.equal(salon.billingRevision, grant.billingRevision)
      assert.deepEqual(await q('SELECT action FROM payments WHERE salon_id=$1', [other]), [
        { action: 'grant' },
      ])
    },
  )
  await assert.rejects(
    service.checkout(s, a.id, { plan: 'base', months: 1, requestId: randomUUID() }, origin),
    status(400),
  )
  const owner = db.scoped({ ownerId: a.id, salonId: s })
  const expired = await review('base', 1)
  await owner("UPDATE subscription_quotes SET valid_until=now()-interval '1 minute' WHERE id=$1", [
    expired.id,
  ])
  await assert.rejects(commit(expired), status(409))
  const outdated = await review('base', 1)
  await owner(
    "UPDATE subscription_quotes SET details=jsonb_set(details,'{monthlyRate}','1000') WHERE id=$1",
    [outdated.id],
  )
  await assert.rejects(commit(outdated), status(409))
  await t.test('neither a cancelled checkout nor a forged OK grants a subscription', async () => {
    const cancelled = callback(await checkout(await review('base', 1)), 'NOK')
    assert.equal((await verify(cancelled)).status, 'cancelled')
    assert.equal(orders.get(cancelled.authority).verifies, 0)
    const rejected = callback(await checkout(await review('base', 1)))
    const order = orders.get(rejected.authority)
    order.rejected = true
    await assert.rejects(verify({ ...rejected, authority: cancelled.authority }), status(409))
    assert.equal(order.verifies, 0)
    assert.equal((await verify(rejected)).status, 'failed')
    assert.equal(order.verifies, 1)
    assert.equal((await me()).plan, null)
    assert.deepEqual(await q('SELECT id FROM payments WHERE salon_id=$1', [s]), [])
  })
  const first = await review('base', 1)
  assert.equal(first.amount, 1_990_000)
  assert.equal(first.action, 'purchase')
  assert.deepEqual(await db.query('SELECT * FROM subscription_quotes'), [])
  assert.deepEqual(await db.scoped({ ownerId: b.id, salonId: s })('SELECT * FROM subscription_quotes'), [])
  await assert.rejects(service.checkout(other, b.id, purchase(first), origin), status(409))
  await assert.rejects(commit({ ...first, months: 3 }), status(409))
  const stale = await review('base', 1)
  const before = orders.size
  const [startA, startB] = await Promise.all([checkout(first), checkout(first)])
  assert.deepEqual(startA, startB)
  assert.equal(orders.size, before + 1)
  await assert.rejects(checkout(first, randomUUID()), status(409))
  await assert.rejects(checkout(stale, first.id), status(409))
  const returned = callback(startA)
  const order = orders.get(returned.authority)
  const records = 'SELECT state FROM subscription_checkouts WHERE id=$1'
  assert.deepEqual(await owner(records, [first.id]), [{ state: 'pending' }])
  assert.deepEqual(await db.query(records, [first.id]), [])
  assert.deepEqual(await db.scoped({ ownerId: b.id, salonId: s })(records, [first.id]), [])
  assert.equal(order.amount, 19_900_000)
  assert.equal(
    order.callback.href,
    origin + '/dashboard/subscription?salonId=' + s + '&checkoutId=' + first.id,
  )
  order.loseResponse = true
  await assert.rejects(verify(returned), status(503))
  assert.equal((await me()).plan, null)
  assert.equal(order.verifies, 1)
  // The quote may have been cleaned up while the customer was at the bank.
  await owner('DELETE FROM subscription_quotes WHERE id=$1', [first.id])
  const [confirmed, duplicate] = await Promise.all([verify(returned), verify(returned)])
  assert.equal(order.verifies, 2) // One lost response plus one shared retry.
  assert.equal(confirmed.status, 'paid')
  assert.equal(confirmed.receipt.refId, String(order.refId))
  assert.deepEqual(confirmed.receipt, duplicate.receipt)
  assert.deepEqual((await checkout(first)).receipt, confirmed.receipt)
  assert.deepEqual(await owner(records, [first.id]), [{ state: 'paid' }])
  const { salon: paid } = confirmed
  assert.equal(paid.plan, 'base')
  assert.deepEqual(duplicate.salon, paid)
  const [{ starts_at: start, expires_at: end }] = await q(
    'SELECT starts_at,expires_at FROM payments WHERE salon_id=$1',
    [s],
  )
  const at = new Date((start.getTime() + end.getTime()) / 2)
  const half = await calculateQuote(q, { ...paid, at }, { plan: 'pro', months: 0 })
  assert.equal(half.amount, 1_000_000)
  assert.equal(half.expiresAt, paid.expiresAt.toISOString())
  // An upgrade only seconds before expiry can cost less than the gateway minimum.
  const closing = { ...paid, at: new Date(end.getTime() - 30_000) }
  const tiny = await calculateQuote(q, closing, { plan: 'pro', months: 0 })
  assert.ok(tiny.due > 0 && tiny.due < 100)
  assert.equal(tiny.available, false)
  const covered = await calculateQuote(q, { ...closing, credit: tiny.amount }, { plan: 'pro', months: 0 })
  assert.deepEqual([covered.due, covered.available], [0, true])
  await assert.rejects(
    service.subscribe(
      s,
      admin.id,
      { plan: 'pro', months: 1, requestId: randomUUID(), billingRevision: '0' },
      'admin',
    ),
    status(409),
  )
  await assert.rejects(commit(stale), status(409))
  await assert.rejects(commit(first, randomUUID()), status(409))
  await assert.rejects(service.exportHistory(s, a.id), status(403))
  const renewal = await review('base', 3)
  assert.equal(renewal.startsAt, paid.expiresAt.toISOString())
  const renewed = await commit(renewal)
  assert.equal(renewed.expiresAt.toISOString(), renewal.expiresAt)
  await assert.rejects(review('pro', 1), status(409))
  const upgrade = await review('pro', 0)
  assert.equal(upgrade.expiresAt, renewal.expiresAt)
  assert.equal(upgrade.action, 'upgrade')
  assert.ok(Math.abs(upgrade.amount - 8_000_000) < 10)
  await commit(upgrade)
  await q("UPDATE salons SET domain='studio.example.com',domain_status='active' WHERE id=$1", [s])
  assert.equal(await custom(), s)
  const second = await review('infinite', 0)
  assert.ok(Math.abs(second.amount - 8_000_000) < 10)
  await commit(second)
  const file = await service.exportHistory(s, a.id)
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(await buffer(file.getStream()))
  const detail = workbook.getWorksheet('تراکنش‌ها')
  assert.equal(detail.rowCount, 8)
  assert.equal(detail.getCell('C5').value, 'ارتقا')
  assert.equal(detail.getCell('D5').value, 'بی‌نهایت')
  assert.equal(detail.getCell('F5').value, second.amount)
  assert.equal(detail.getCell('K8').value, confirmed.receipt.refId)
  assert.equal(
    workbook.getWorksheet('خلاصه').getCell('F13').value,
    first.amount + renewal.amount + upgrade.amount + second.amount,
  )
  await assert.rejects(service.exportHistory(s, b.id), status(404))

  const downgrade = await review('base', 6)
  assert.equal(downgrade.startsAt, second.expiresAt)
  const pending = await commit(downgrade)
  assert.equal(pending.plan, 'infinite')
  assert.equal(pending.scheduled.plan, 'base')
  assert.equal(await custom(), s)
  await assert.rejects(review('base', 1), status(409))
  await assert.rejects(
    service.subscribe(
      s,
      admin.id,
      { plan: 'pro', months: 1, requestId: randomUUID(), billingRevision: pending.billingRevision },
      'admin',
    ),
    status(409),
  )
  const cancel = () => service.cancel(s, a.id, { paymentId: pending.scheduled.paymentId })
  await assert.rejects(service.cancel(s, b.id, { paymentId: pending.scheduled.paymentId }), status(404))
  await assert.rejects(service.cancel(s, a.id, { paymentId: randomUUID() }), status(409))
  await Promise.all([cancel(), cancel()])
  assert.equal((await me()).credit, 11_940_000)
  assert.equal((await me()).scheduled, null)
  const cheaper = await review('base', 1)
  assert.equal(cheaper.creditUsed, 1_990_000)
  assert.equal(cheaper.due, 0)
  const prior = orders.size
  const next = await commit(cheaper)
  assert.equal(orders.size, prior)
  assert.deepEqual(
    await owner('SELECT source, gateway_ref FROM payments WHERE id=$1', [next.scheduled.paymentId]),
    [{ source: 'credit', gateway_ref: null }],
  )
  assert.equal(next.credit, 9_950_000)
  await cancel()
  assert.equal((await me()).scheduled.paymentId, next.scheduled.paymentId)

  // Move the paid boundary into the past, without a separate job or session refresh.
  await q("UPDATE salons SET expires_at=now()-interval '2 seconds' WHERE id=$1", [s])
  await q("UPDATE payments SET starts_at=now()-interval '2 seconds' WHERE id=$1", [next.scheduled.paymentId])
  const after = await me()
  assert.equal(after.plan, 'base')
  assert.equal(after.scheduled, null)
  assert.equal(after.domain, 'studio.example.com')
  await assert.rejects(custom(), status(404))
  await assert.rejects(service.cancel(s, a.id, { paymentId: next.scheduled.paymentId }), status(409))
  await assert.rejects(service.exportHistory(s, a.id), status(403))
  const use = await review('base', 6)
  assert.equal(use.creditUsed, 9_950_000)
  assert.equal(use.due, 1_990_000)
  const partial = callback(await checkout(use))
  assert.equal(orders.get(partial.authority).amount, 19_900_000)
  assert.equal((await me()).credit, 9_950_000)
  await commit(use)
  assert.equal(orders.get(partial.authority).verifies, 1)
  assert.equal((await me()).credit, 0)
  assert.equal(
    (await db.scoped({ ownerId: a.id, salonId: s })('SELECT * FROM subscription_quotes')).length,
    0,
  )

  await t.test('partial credit never produces an unpayable balance or changes the price', async () => {
    const [{ id: ownerId }] = await q(
      "INSERT INTO users(phone,name) VALUES ('09123333333','نیلوفر نوری') RETURNING id",
    )
    const [{ id }] = await q(
      "INSERT INTO salons(owner_id,name,slug,billing_credit) VALUES ($1,'Credit','credit',1989980) RETURNING id",
      [ownerId],
    )
    const quote = await service.quote(id, ownerId, { plan: 'base', months: 1 })
    assert.deepEqual([quote.amount, quote.creditUsed, quote.due], [1990000, 1989900, 100])
    const start = await service.checkout(id, ownerId, purchase(quote), origin)
    const returned = callback(start)
    assert.equal(orders.get(returned.authority).amount, 1000)
    const result = await service.verify(id, ownerId, returned)
    assert.equal(result.status, 'paid')
    assert.equal(result.salon.credit, 80)
    assert.equal(result.receipt.paid + result.receipt.creditUsed, quote.amount)
  })

  await t.test(
    'wallet settles each plan change once and uses full subscription credit before the debit',
    async () => {
      const [{ id: ownerId }] = await q(
        "INSERT INTO users(phone,name) VALUES ('09125555555','سمیه مهدوی') RETURNING id",
      )
      const [{ id }] = await q(
        "INSERT INTO salons(owner_id,name,slug,billing_credit) VALUES ($1,'Wallet','wallet',1989980) RETURNING id",
        [ownerId],
      )
      const owner = db.scoped({ ownerId, salonId: id })
      const quote = (plan, months) => service.quote(id, ownerId, { plan, months })
      const pay = (draft, method = 'wallet') =>
        service.checkout(id, ownerId, { ...purchase(draft), method, walletDue: 1 }, origin)
      const initial = await quote('base', 1)
      assert.deepEqual([initial.due, initial.walletDue], [100, 20])
      await assert.rejects(pay(initial, 'cash'), status(400))
      await assert.rejects(pay(initial), status(409))
      assert.deepEqual(await owner('SELECT id FROM payments'), [])
      await owner(
        `INSERT INTO wallet_entries(salon_id,kind,reference_id,amount,description,ref_id)
       VALUES($1,'customer',gen_random_uuid(),12000000,'payment','1000000001')`,
        [id],
      )
      const before = orders.size
      const [first, repeated] = await Promise.all([pay(initial), pay(initial)])
      assert.equal(first.status, 'paid')
      assert.deepEqual(first.receipt, repeated.receipt)
      assert.equal(first.receipt.paid, 20)
      assert.equal(first.receipt.creditUsed, 1989980)
      assert.equal(first.salon.credit, 0)
      assert.equal(first.receipt.source, 'wallet')
      assert.equal(first.receipt.refId, null)
      assert.deepEqual((await pay(initial)).receipt, first.receipt)
      await assert.rejects(pay(initial, 'gateway'), status(409))
      const renewal = await pay(await quote('base', 1))
      assert.equal(renewal.receipt.action, 'renew')
      const upgrade = await pay(await quote('pro', 0))
      assert.equal(upgrade.receipt.action, 'upgrade')
      assert.equal(upgrade.receipt.expiresAt, renewal.receipt.expiresAt)
      const downgrade = await pay(await quote('base', 1))
      assert.equal(downgrade.receipt.action, 'downgrade')
      const cancel = () => service.cancel(id, ownerId, { paymentId: downgrade.salon.scheduled.paymentId })
      assert.equal((await cancel()).credit, 1990000)
      assert.equal((await cancel()).credit, 1990000)
      assert.equal(orders.size, before)
      const pending = await quote('pro', 1)
      const redirect = await pay(pending, 'gateway')
      assert.equal(redirect.status, 'redirect')
      await assert.rejects(pay(pending), status(409))
      const debits = await owner(
        `SELECT p.action, e.amount::float8 AS amount FROM payments p
       JOIN wallet_entries e ON e.reference_id=p.id AND e.salon_id=p.salon_id
       WHERE p.source='wallet' AND e.kind='subscription' ORDER BY p.created_at`,
      )
      assert.deepEqual(
        debits,
        [first, renewal, upgrade, downgrade].map(({ receipt }) => ({
          action: receipt.action,
          amount: receipt.paid,
        })),
      )
    },
  )

  await t.test(
    'natural expiry during payment preserves a full purchased term but never a stale upgrade',
    async () => {
      for (const [index, plan] of ['pro', 'base', 'infinite'].entries()) {
        const [{ id: ownerId }] = await q(
          "INSERT INTO users(phone,name) VALUES ($1,'آرزو احمدی') RETURNING id",
          ['0912444444' + index],
        )
        const [{ id }] = await q(
          `INSERT INTO salons(owner_id,name,slug,plan,expires_at)
        VALUES ($1,'Ending',$2,'pro',now()+interval '1 day') RETURNING id`,
          [ownerId, 'ending-' + plan],
        )
        const quote = await service.quote(id, ownerId, { plan, months: plan === 'infinite' ? 0 : 1 })
        const start = await service.checkout(id, ownerId, purchase(quote), origin)
        const returned = callback(start)
        // Advance the server clock past the prepaid boundary without a real timer.
        const settlement = new Date(
          Date.parse(plan === 'infinite' ? quote.expiresAt : quote.startsAt) + 60_000,
        )
        const delayed = new Subscriptions({
          transaction: (work, scope) =>
            db.transaction(
              (query) =>
                work(async (sql, params) => {
                  const rows = await query(sql, params)
                  if (rows[0]?.at instanceof Date) rows[0].at = settlement
                  return rows
                }),
              scope,
            ),
        })
        const paid = await delayed.verify(id, ownerId, returned)
        if (plan === 'infinite') {
          assert.equal(paid.status, 'review')
          continue
        }
        assert.equal(paid.status, 'paid')
        assert.equal(paid.salon.plan, plan)
        assert.equal(paid.salon.scheduled, null)
        assert.equal(paid.receipt.startsAt, settlement.toISOString())
        assert.equal(paid.receipt.expiresAt, await periodEnd(q, settlement.toISOString(), 1))
        assert.deepEqual((await delayed.verify(id, ownerId, returned)).receipt, paid.receipt)
      }
    },
  )
})

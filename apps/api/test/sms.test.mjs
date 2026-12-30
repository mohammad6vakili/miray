import { test } from 'node:test'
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
const { Access, hash, sessionCookie } = loadTS('../src/access.ts', import.meta.url)
const { SmsPaymentsController } = loadTS('../src/checkout.ts', import.meta.url)
const { SmsService } = loadTS('../src/sms.ts', import.meta.url)
const { Subscriptions } = loadTS('../src/subscriptions.ts', import.meta.url)
const { plans, smsUnitPrice, smsTotal, smsMaxQuantity } = loadTS(
  '../../../packages/contracts/index.ts',
  import.meta.url,
)
const status = (code) => (err) => err.status === code
const purchase = (quantity) => ({ quantity, unitPrice: 300, requestId: randomUUID() })
const wallet = (quantity) => ({ ...purchase(quantity), method: 'wallet', amount: 1 })
const message = (text) => ({ text, to: '09120000000', requestId: randomUUID() })

test('SMS quantities and charges use whole tomans independently of subscriptions', () => {
  assert.deepEqual(
    plans.map((p) => p.smsPerMonth),
    [100, 300, 500],
  )
  assert.equal(smsUnitPrice, 300)
  assert.equal(smsTotal(1), 300)
  assert.equal(smsTotal(1000), 300_000)
  for (const n of [0, -1, 1.5, '1', undefined, NaN, Infinity, smsMaxQuantity + 1])
    assert.throws(() => smsTotal(n))
})

test('salon SMS billing, monthly allowances and central dispatch', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'miray-sms-'))
  process.env.MIRAY_DATA_DIR = dir
  const db = new Database()
  t.after(async () => {
    await db.onModuleDestroy()
    await rm(dir, { recursive: true, force: true })
  })
  await db.onModuleInit()
  const q = db.scoped({ admin: true })
  const [{ id: ownerId }, { id: other }] = await q(
    "INSERT INTO users(phone,name) VALUES ('09121111111','هلن رضایی'),('09122222222','بهار جوادی') RETURNING id",
  )
  const [{ id: salonId }, { id: second }] = await q(
    "INSERT INTO salons(owner_id,name,slug) VALUES ($1,'One','one'),($2,'Two','two') RETURNING id",
    [ownerId, other],
  )
  const scope = { ownerId, salonId }
  const otherScope = { ownerId: other, salonId: second }
  const owner = db.scoped(scope)
  const gateway = new SmsPaymentsController(db, new Access(db))
  const session = async (userId, host, tenantId) => {
    const token = randomUUID()
    await db.query(
      "INSERT INTO sessions(token_hash,user_id,host,tenant_id,expires_at) VALUES ($1,$2,$3,$4,now()+interval '1 hour')",
      [hash(token), userId, host, tenantId],
    )
    return { cookies: { [sessionCookie]: token }, get: () => host + ':3000' }
  }
  const request = await session(ownerId, 'one.localhost', salonId)
  const otherRequest = await session(other, 'two.localhost', second)
  const charge = async (quantity, req = request, id = salonId) => {
    const order = await gateway.checkout(req, id, purchase(quantity))
    const result = await gateway.confirm(req, id, callback(order))
    assert.equal(result.status, 'paid')
  }
  const subscriptions = new Subscriptions(db)
  const change = async (plan, months, target = scope) => {
    const { id } = await subscriptions.quote(target.salonId, target.ownerId, { plan, months })
    const checkout = await subscriptions.checkout(
      target.salonId,
      target.ownerId,
      { plan, months, requestId: id, quoteId: id },
      'http://localhost:3000',
    )
    const result =
      checkout.status === 'paid'
        ? checkout
        : await subscriptions.verify(target.salonId, target.ownerId, callback(checkout))
    assert.equal(result.status, 'paid')
    return result.salon
  }
  let calls = 0
  const sms = new SmsService(db, {
    units: (text) => text.length,
    send: async ({ text }) => {
      calls++
      if (text === '?') throw new Error('timeout')
      return text.startsWith('-') ? 'rejected' : 'sent'
    },
  })
  const check = async (free, paid) => {
    const account = await sms.account(scope)
    assert.deepEqual([account.free, account.paid, account.total], [free, paid, free + paid])
    return account
  }
  await t.test(
    'charges are validated, idempotent and isolated between independently owned salons',
    async () => {
      await assert.rejects(new SmsService(db).send(scope, message('a')), status(503))
      await assert.rejects(sms.account({ ownerId: other, salonId }), status(404))
      await assert.rejects(sms.topUp({ ownerId: other, salonId }, wallet(100)), status(404))
      for (const n of [0, -1, 0.5, '1', null, 100_001])
        await assert.rejects(sms.topUp(scope, wallet(n)), status(400))
      await assert.rejects(sms.topUp(scope, { ...wallet(1), unitPrice: 30 }), status(409))
      await assert.rejects(sms.send(scope, message('a')), status(409))
      assert.equal(calls, 0)
      const topup = purchase(8)
      await assert.rejects(sms.topUp(scope, topup), status(400))
      const order = await gateway.checkout(request, salonId, topup)
      const returned = callback(order)
      const payment = orders.get(returned.authority)
      assert.equal(payment.amount, 24_000)
      assert.equal(payment.callback.origin, 'http://one.localhost:3000')
      assert.equal(payment.callback.pathname, '/dashboard/sms')
      assert.equal(payment.callback.searchParams.get('salonId'), salonId)
      assert.equal(payment.callback.searchParams.get('checkoutId'), order.checkoutId)
      payment.loseResponse = true
      await assert.rejects(gateway.confirm(request, salonId, returned), status(503))
      assert.deepEqual((await check(0, 0)).payments, [])
      assert.deepEqual(await gateway.checkout(request, salonId, topup), order)
      const success = await gateway.confirm(request, salonId, returned)
      assert.equal(success.status, 'paid')
      assert.deepEqual(await gateway.confirm(request, salonId, returned), success)
      assert.equal(payment.verifies, 2)
      await assert.rejects(sms.topUp(scope, { ...topup, method: 'wallet' }), status(409))
      const { payments } = await check(0, 8)
      assert.equal(payments.length, 1)
      assert.equal(payments[0].amount, 2400)
      assert.equal(payments[0].source, 'zarinpal_sandbox')
      assert.equal(payments[0].refId, String(payment.refId))
      assert.deepEqual(await db.query('SELECT * FROM sms_payments'), [])
      assert.deepEqual(await db.scoped(otherScope)('SELECT * FROM sms_payments'), [])
      assert.deepEqual(await db.scoped({ ownerId: other, salonId })('SELECT * FROM sms_payments'), [])
      await assert.rejects(
        db.scoped(otherScope)(
          "INSERT INTO sms_payments(salon_id,actor_id,request_id,quantity,unit_price,source) VALUES ($1,$2,$3,1,300,'wallet')",
          [salonId, ownerId, randomUUID()],
        ),
        (e) => e.code === '42501',
      )
      assert.equal((await sms.account(otherScope)).total, 0)
    },
  )
  await t.test(
    'upgrade raises only the ceiling, future renewals and downgrades grant nothing early',
    async () => {
      const start = await change('base', 3)
      const initial = await check(100, 8)
      assert.ok(Date.parse(initial.resetAt) < start.expiresAt.getTime())
      const action = message('a'.repeat(99))
      await Promise.all([sms.send(scope, action), sms.send(scope, action)])
      assert.equal(calls, 1)
      await assert.rejects(sms.send(scope, { ...action, text: 'b' }), status(409))
      assert.deepEqual(await db.scoped(otherScope)('SELECT * FROM sms_usage'), [])
      assert.deepEqual(await db.query('SELECT * FROM sms_usage'), [])
      await check(1, 8)
      await change('base', 1)
      await change('pro', 0)
      assert.equal((await check(300 - 99, 8)).resetAt, initial.resetAt)
      await change('infinite', 0)
      const next = await change('base', 1)
      assert.equal((await check(500 - 99, 8)).resetAt, initial.resetAt)
      await subscriptions.cancel(salonId, ownerId, { paymentId: next.scheduled.paymentId })
      await charge(2)
      const [salon] = await q('SELECT billing_credit,expires_at FROM salons WHERE id=$1', [salonId])
      assert.equal(Number(salon.billing_credit), 1_990_000)
      assert.equal(salon.expires_at.toISOString(), next.expiresAt.toISOString())
      await check(500 - 99, 10)
    },
  )
  await t.test(
    'debits free first, releases rejected reservations, blocks overspending and reconciles timeouts once',
    async () => {
      const remainingFree = 500 - 99
      const reject = await sms.send(scope, message('-'.repeat(remainingFree + 4)))
      assert.deepEqual([reject.free, reject.paid, reject.status], [remainingFree, 4, 'rejected'])
      await check(remainingFree, 10)
      const sent = await sms.send(scope, message('x'.repeat(remainingFree + 8)))
      assert.deepEqual([sent.free, sent.paid], [remainingFree, 8])
      await check(0, 2)
      const hold = message('?')
      await assert.rejects(sms.send(scope, hold), /timeout/)
      const pending = await sms.send(scope, hold)
      assert.equal(pending.status, 'pending')
      await check(0, 1)
      await assert.rejects(sms.settle(otherScope, pending.id, 'rejected'), status(409))
      await Promise.all([
        sms.settle(scope, pending.id, 'rejected'),
        sms.settle(scope, pending.id, 'rejected'),
      ])
      await assert.rejects(sms.settle(scope, pending.id, 'sent'), status(409))
      await check(0, 2)
      const results = await Promise.allSettled([
        sms.send(scope, message('aa')),
        sms.send(scope, message('bb')),
      ])
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
      assert.equal(results.find((r) => r.status === 'rejected').reason.status, 409)
      await check(0, 0)
      await charge(50)
      await check(0, 50)
      assert.equal(calls, 5)
    },
  )
  await t.test(
    'a scheduled change restarts the allowance once, expiry and suspension preserve paid units',
    async () => {
      const next = await change('pro', 1)
      await check(0, 50)
      await q("UPDATE salons SET expires_at=now()-interval '1 millisecond' WHERE id=$1", [salonId])
      await q("UPDATE payments SET starts_at=now()-interval '1 millisecond' WHERE id=$1", [
        next.scheduled.paymentId,
      ])
      await check(300, 50)
      await sms.send(scope, message('hello'))
      await check(295, 50)
      await q('UPDATE salons SET suspended=true WHERE id=$1', [salonId])
      await assert.rejects(sms.topUp(scope, wallet(2)), status(403))
      await assert.rejects(gateway.checkout(request, salonId, purchase(2)), status(403))
      await assert.rejects(sms.send(scope, message('a')), status(403))
      await q('UPDATE salons SET suspended=false WHERE id=$1', [salonId])
      await check(295, 50)
      await q(
        "UPDATE salons SET expires_at=now()-interval '1 month',next_expires_at=now()-interval '1 day' WHERE id=$1",
        [salonId],
      )
      assert.equal((await check(0, 50)).resetAt, null)
      await change('base', 1)
      await check(100, 50)
      assert.ok((await owner('SELECT id FROM sms_usage')).length > 0)
    },
  )
  await t.test(
    'multi-month purchases reset unused and spent free units at the Tehran anniversary',
    async () => {
      await change('base', 3, otherScope)
      await charge(25, otherRequest, second)
      // Represent the second month of a term that started at midnight in Tehran.
      const [{ cutoff, reset }] = await q(
        `WITH moment AS (
        SELECT date_trunc('month',now() AT TIME ZONE 'Asia/Tehran') AS month
      )
      UPDATE payments SET starts_at=(month-interval '1 month') AT TIME ZONE 'Asia/Tehran'
      FROM moment WHERE salon_id=$1
      RETURNING month AT TIME ZONE 'Asia/Tehran' AS cutoff,
                (month+interval '1 month') AT TIME ZONE 'Asia/Tehran' AS reset`,
        [second],
      )
      const scoped = db.scoped(otherScope)
      await scoped(
        `INSERT INTO sms_usage(salon_id,request_id,payload_hash,free_units,paid_units,status,created_at)
      VALUES ($1,gen_random_uuid(),'old',84,0,'sent',$2::timestamptz-interval '1 millisecond'),
             ($1,gen_random_uuid(),'new',3,0,'sent',$2::timestamptz)`,
        [second, cutoff],
      )
      const account = await sms.account(otherScope)
      assert.equal(account.free, 97)
      assert.equal(account.paid, 25)
      assert.equal(account.resetAt, reset.toISOString())
      await check(100, 50)
    },
  )
  await t.test('future renewals superseded by a grant cannot refill a later subscription', async () => {
    const [{ id: thirdOwner }, { id: admin }] = await q(
      "INSERT INTO users(phone,name) VALUES ('09123333333','ندا بابایی'),($1,'مدیر میرای') RETURNING id",
      [adminPhone],
    )
    const [{ id }] = await q(
      "INSERT INTO salons(owner_id,name,slug,plan,expires_at) VALUES ($1,'Three','three','base',now()+interval '1 month') RETURNING id",
      [thirdOwner],
    )
    await q(
      `INSERT INTO payments(salon_id,actor_id,request_id,plan,previous_plan,action,months,amount,source,created_at,starts_at)
       VALUES ($1,$2,'advance','base','base','renew',1,1990000,'test',now()-interval '4 months',now()-interval '1 day'),
              ($1,$3,'conversion','infinite','base','grant',1,0,'admin',now()-interval '3 months',now()-interval '3 months'),
              ($1,$2,'fresh','base',NULL,'purchase',1,1990000,'test',now()-interval '3 days',now()-interval '3 days')`,
      [id, thirdOwner, admin],
    )
    const third = { ownerId: thirdOwner, salonId: id }
    await db.scoped(third)(
      `INSERT INTO sms_usage(salon_id,request_id,payload_hash,free_units,paid_units,status,created_at)
       VALUES ($1,gen_random_uuid(),'before',22,0,'sent',now()-interval '2 days')`,
      [id],
    )
    assert.equal((await sms.account(third)).free, 78)
  })
  await t.test(
    'wallet SMS purchases exclude held funds, keep one debit and respect pending bank orders',
    async () => {
      await owner(
        `INSERT INTO wallet_entries(salon_id,kind,reference_id,amount,description,ref_id)
       VALUES($1,'customer',gen_random_uuid(),900,'payment','9001'),
             ($1,'hold',gen_random_uuid(),300,'withdrawal',null)`,
        [salonId],
      )
      const pending = purchase(1)
      const order = await gateway.checkout(request, salonId, pending)
      await assert.rejects(sms.topUp(scope, { ...pending, method: 'wallet' }), status(409))
      assert.equal((await gateway.confirm(request, salonId, callback(order, 'NOK'))).status, 'cancelled')
      await assert.rejects(sms.topUp(scope, { ...pending, method: 'wallet' }), status(409))
      await assert.rejects(sms.topUp(scope, wallet(3)), status(409))
      await assert.rejects(sms.topUp(scope, { ...wallet(1), method: 'gateway' }), status(400))
      const attempts = [wallet(2), wallet(2)]
      const results = await Promise.allSettled(attempts.map((order) => sms.topUp(scope, order)))
      assert.equal(results.filter((r) => r.status === 'rejected' && r.reason.status === 409).length, 1)
      const successful = attempts[results.findIndex((r) => r.status === 'fulfilled')]
      const retry = await sms.topUp(scope, successful)
      await assert.rejects(sms.topUp(scope, { ...successful, quantity: 1 }), status(409))
      await assert.rejects(
        gateway.checkout(request, salonId, {
          requestId: successful.requestId,
          quantity: successful.quantity,
          unitPrice: successful.unitPrice,
        }),
        status(409),
      )
      assert.equal(retry.paid, 52)
      const payments = retry.payments.filter((p) => p.source === 'wallet')
      assert.equal(payments.length, 1)
      assert.equal(payments[0].refId, null)
      assert.equal(payments[0].amount, 600)
      assert.deepEqual(
        await owner("SELECT reference_id, amount::float8 AS amount FROM wallet_entries WHERE kind='sms'"),
        [{ reference_id: payments[0].id, amount: 600 }],
      )
    },
  )
})

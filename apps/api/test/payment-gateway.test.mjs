import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { require as loadTS } from 'tsx/cjs/api'

const { sendGatewayPayment, requestPayment, paymentUrl, verifyPayment } = loadTS(
  '../src/payment-gateway.ts',
  import.meta.url,
)
const { plans } = loadTS('../../../packages/contracts/index.ts', import.meta.url)

test('only the gateway receives rials for a total calculated in tomans', async () => {
  const sent = []
  const send = async (amountRial) => {
    sent.push(amountRial)
    return 'receipt'
  }
  for (const plan of plans) {
    assert.equal(await sendGatewayPayment(plan.price * 3, send), 'receipt')
  }
  assert.deepEqual(sent, [59_700_000, 119_700_000, 179_700_000])
  assert.deepEqual(
    plans.map((plan) => plan.price),
    [1_990_000, 3_990_000, 5_990_000],
  )
})

test('invalid charges and unsafe conversions never reach the gateway', async () => {
  const send = async () => assert.fail('unexpected gateway call')
  for (const amount of [0, -1, 0.5, '5000', NaN, Infinity, Math.floor(Number.MAX_SAFE_INTEGER / 10) + 1]) {
    await assert.rejects(sendGatewayPayment(amount, send), RangeError)
  }
})

const gateway = 'https://sandbox.zarinpal.com/pg/'
const authority = 'S' + 'aB3'.repeat(11) + '89'
const callback = 'http://localhost:3000/dashboard/subscription?checkoutId=123'
const description = 'خرید اشتراک حرفه‌ای'
const request = () => requestPayment(3_990_000, callback, description)
const verify = () => verifyPayment(3_990_000, authority)

test('request and verification post the same merchant and rial amount to the sandbox', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ data: { code: 100, authority }, errors: [] }),
  )
  assert.equal(await request(), authority)
  assert.equal(paymentUrl(authority), gateway + 'StartPay/' + authority)

  fetch.mock.mockImplementation(async () => Response.json({ data: { code: 100, ref_id: 12345 }, errors: [] }))
  assert.equal(await verify(), '12345')
  const [order, confirmation] = fetch.mock.calls.map(({ arguments: [url, init] }) => {
    assert.equal(init.method, 'POST')
    assert.equal(new Headers(init.headers).get('content-type'), 'application/json')
    return { url: String(url), body: JSON.parse(init.body) }
  })
  assert.equal(order.url, gateway + 'v4/payment/request.json')
  assert.equal(order.body.currency, 'IRR')
  assert.equal(order.body.amount, 39_900_000)
  assert.equal(order.body.callback_url, callback)
  assert.equal(order.body.description, description)
  assert.equal(order.body.merchant_id.length, 36)
  assert.equal(confirmation.url, gateway + 'v4/payment/verify.json')
  assert.equal(confirmation.body.amount, order.body.amount)
  assert.equal(confirmation.body.merchant_id, order.body.merchant_id)
  assert.equal(confirmation.body.authority, authority)
})

test('sub-minimum charges and invalid sandbox authorities cannot start checkout', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ data: { code: 100, authority } }),
  )
  await assert.rejects(requestPayment(99, callback, description), { status: 503 })
  assert.equal(fetch.mock.callCount(), 0)
  for (const data of [
    { code: 101, authority },
    { code: 100 },
    { code: 100, authority: 'A' + authority.slice(1) },
    { code: 100, authority: authority.slice(0, -1) },
    { code: 100, authority: authority.slice(0, -1) + '/' },
  ]) {
    fetch.mock.mockImplementation(async () => Response.json({ data }))
    await assert.rejects(request(), { status: 503 })
  }
})

test('repeat verification keeps the original reference and only -51 signals non-payment', async (t) => {
  const ref_id = '12345678901234567890'
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ data: { code: 101, ref_id } }))
  assert.equal(await verify(), ref_id)
  for (const reply of [{ errors: { code: -51 }, data: [] }, { data: { code: -51 } }]) {
    fetch.mock.mockImplementation(async () => Response.json(reply))
    assert.equal(await verify(), null)
  }
  for (const status of [400, 422]) {
    fetch.mock.mockImplementation(async () => Response.json({ errors: { code: -51 }, data: [] }, { status }))
    assert.equal(await verify(), null)
    await assert.rejects(request(), { status: 503 })
  }
  for (const code of [-9, -50, -54]) {
    fetch.mock.mockImplementation(async () => Response.json({ errors: { code }, data: [] }))
    await assert.rejects(verify(), { status: 503 })
  }
})

test('a success code alone cannot verify payment without a valid reference', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({}))
  for (const ref_id of [undefined, null, '', 'abc', 0, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    fetch.mock.mockImplementation(async () => Response.json({ data: { code: 100, ref_id } }))
    await assert.rejects(verify(), { status: 503 })
  }
})

test('transport failures, bad HTTP statuses and malformed replies leave payments unconfirmed', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({}))
  for (const failure of [
    async () => {
      throw new TypeError('Network unavailable')
    },
    async () => Response.json({ data: { code: 100, authority, ref_id: 12345 } }, { status: 502 }),
    async () => Response.json({ data: { code: 100, authority, ref_id: 12345 } }, { status: 400 }),
    async () => Response.json({ errors: { code: -51 }, data: [] }, { status: 502 }),
    async () => new Response('invalid JSON'),
    async () => Response.json(null),
  ]) {
    fetch.mock.mockImplementation(failure)
    await assert.rejects(request(), { status: 503 })
    await assert.rejects(verify(), { status: 503 })
  }
})

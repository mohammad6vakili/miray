import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { require as loadTS } from 'tsx/cjs/api'

const { sendGatewayPayment } = loadTS('../src/payment-gateway.ts', import.meta.url)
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

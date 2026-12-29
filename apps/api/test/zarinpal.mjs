import { strict as assert } from 'node:assert'

// This module runs in the isolated test process only. Never contact a real gateway.
export const orders = new Map()
const merchant = '00000000-0000-4000-8000-000000000001'
process.env.ZARINPAL_SANDBOX_MERCHANT_ID = merchant
const base = 'https://sandbox.zarinpal.com/pg/v4/payment/'
const success = (data) => Response.json({ data, errors: [] })
const failure = (code) => Response.json({ data: [], errors: { code, message: 'Rejected' } })

globalThis.fetch = async (input, options) => {
  const url = String(input)
  assert.equal(options.method, 'POST')
  const { merchant_id, amount, authority, callback_url, description, currency } = JSON.parse(options.body)
  assert.equal(merchant_id, merchant)
  assert.ok(Number.isSafeInteger(amount) && amount > 0)
  if (url === base + 'request.json') {
    assert.equal(currency, 'IRR')
    assert.ok(description.length > 0)
    const callback = new URL(callback_url)
    if (callback.pathname.startsWith('/pay/')) {
      assert.match(callback.pathname, /^\/pay\/[a-f0-9-]{36}$/)
    } else if (['/dashboard/wallet', '/dashboard/account/wallet'].includes(callback.pathname)) {
      assert.match(callback.searchParams.get('depositId'), /^[a-f0-9-]{36}$/)
      assert.equal(callback.searchParams.has('salonId'), callback.pathname === '/dashboard/wallet')
    } else {
      assert.ok(['/dashboard/subscription', '/dashboard/sms'].includes(callback.pathname))
      assert.ok(callback.searchParams.get('salonId'))
    }
    assert.ok(callback.searchParams.get('checkoutId') || callback.searchParams.get('depositId'))
    const id = 'S' + String(orders.size + 1).padStart(35, '0')
    orders.set(id, { amount, callback, verifies: 0, refId: 100000 + orders.size })
    return success({ code: 100, authority: id })
  }
  assert.equal(url, base + 'verify.json')
  const order = orders.get(authority)
  if (!order || order.amount !== amount) return failure(-50)
  order.verifies++
  if (order.rejected) return failure(-51)
  if (order.loseResponse && order.verifies === 1) throw new TypeError('Response lost after verification')
  return success({ code: order.verifies === 1 ? 100 : 101, ref_id: order.refId })
}

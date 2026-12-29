import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { adminPhone, boot, callback, client, ownerFactory, salonContact } from './fixture.mjs'

const bank = {
  bank: 'بانک پارسیان',
  holder: 'سارا احمدی',
  iban: 'IR820540102680020817909002',
  cardNumber: '6221061234567891',
}
const approval = { from: 'requested', status: 'approved' }
const rejection = { from: 'requested', status: 'rejected', reason: 'مغایرت مشخصات حساب' }
// Use a receipt above the ordinary JSON limit to exercise the private upload parser.
function receipt(bytes) {
  const content = Buffer.alloc(bytes, ' ')
  content.write('%PDF-1.5\n')
  content.write('%%EOF\n', bytes - 6)
  return { name: 'receipt.pdf', data: 'data:application/pdf;base64,' + content.toString('base64') }
}
const pdf = receipt(128 * 1024)
const payment = { from: 'approved', status: 'paid', attachment: pdf }
const image = {
  name: 'note.png',
  data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
}

function payout(accountId, amount) {
  return { accountId, amount, requestId: randomUUID() }
}

test('salon wallets, deposits and payout settlement', async (t) => {
  const base = await boot(t)
  const admin = client(base)
  await admin.login(adminPhone)
  const customer = client(base)
  const newOwner = ownerFactory(base)
  const overview = () => admin.send('/admin/wallet')

  async function workspace(slug) {
    const { owner, phone, ownerName } = await newOwner()
    const salon = await owner.send('/salons', 'POST', {
      ...salonContact,
      slug,
      ownerName,
      name: 'سالن ' + slug,
    })
    const root = '/salons/' + salon.id + '/wallet'
    const balance = async (available, held = 0) => {
      assert.deepEqual(await owner.send(root + '/balance'), { available, held })
      const row = (await overview()).balances.find((b) => b.salonId === salon.id)
      assert.deepEqual(row, { salonId: salon.id, available, held })
    }
    const fund = async (amount) => {
      const order = await owner.send(root + '/deposits/checkout', 'POST', { amount, requestId: randomUUID() })
      assert.equal((await owner.send(root + '/deposits/verify', 'POST', callback(order))).status, 'paid')
      await balance(amount)
    }
    const account = async () => (await owner.send(root + '/accounts', 'POST', bank)).accounts[0].id
    return { owner, phone, salon, root, balance, fund, account }
  }

  await t.test('only the salon owner can manage its wallet and normalized bank accounts', async () => {
    const { owner, phone, root, balance } = await workspace('yas')
    const other = await workspace('laleh')
    const tenant = client(base, 'yas.localhost:3412')
    await tenant.login(phone)
    await balance(0)
    for (const path of [root, root + '/balance']) {
      await customer.send(path, 'GET', undefined, 401)
      await admin.send(path, 'GET', undefined, 403)
      await other.owner.send(path, 'GET', undefined, 404)
      await tenant.send(path, 'GET', undefined, 401, 'localhost')
    }
    await owner.send('/admin/wallet', 'GET', undefined, 403)
    await customer.send('/admin/wallet', 'GET', undefined, 401)
    await tenant.send(other.root, 'GET', undefined, 404)
    await other.owner.send(root + '/accounts', 'POST', bank, 404)
    for (const invalid of [
      { iban: bank.iban.slice(0, -1) + '3' },
      { iban: 'IR550171111111111111111111' },
      { iban: 'IR' + bank.iban },
      { holder: ' ' },
      { bank: '' },
      { bank: 'بانک نامعتبر' },
      { cardNumber: undefined, cardLast4: '7891' },
      { cardNumber: 1234 },
      { cardNumber: '622106123456789' },
      { cardNumber: '6221061234567892' },
      { cardNumber: '6037991234567893' },
    ]) {
      await owner.send(root + '/accounts', 'POST', { ...bank, ...invalid }, 400)
    }
    const { accounts } = await tenant.send(root + '/accounts', 'POST', {
      ...bank,
      iban: 'ir۸۲ ۰۵۴۰-۱۰۲۶ ۸۰۰۲ ۰۸۱۷ ۹۰۹۰ ۰۲',
      cardNumber: '۶۲۲۱ ۰۶۱۲-۳۴۵۶ ۷۸۹۱',
    })
    assert.deepEqual(accounts, [
      { bank: bank.bank, holder: bank.holder, iban: bank.iban, id: accounts[0].id, cardLast4: '7891' },
    ])
    await owner.send(root + '/accounts', 'POST', bank, 409)
    const accountId = accounts[0].id
    const foreignId = await other.account()
    await owner.send(root + '/accounts/' + foreignId, 'DELETE', undefined, 404)
    await owner.send(root + '/accounts/' + foreignId, 'PATCH', bank, 404)
    await other.owner.send(root + '/accounts/' + accountId, 'PATCH', bank, 404)
    await owner.send(root + '/withdrawals', 'POST', payout(foreignId, 1), 404)
    for (const amount of [0, -1, 0.5, '100', 1_000_000_001]) {
      await owner.send(root + '/withdrawals', 'POST', payout(accountId, amount), 400)
    }
    await owner.send(root + '/withdrawals', 'POST', payout(accountId, 1), 409)
    assert.deepEqual((await owner.send(root)).withdrawals, [])
    await balance(0)
  })

  await t.test(
    'bank edits preserve old payouts and reject stale IDs and conflicting replacements',
    async () => {
      const { owner, root, account, fund } = await workspace('lotus')
      const accounts = root + '/accounts'
      const old = await account()
      await fund(50_000)
      const result = await owner.send(root + '/withdrawals', 'POST', payout(old, 10_000))
      const [withdrawal] = result.withdrawals
      assert.deepEqual(withdrawal.account, result.accounts[0])
      await admin.send('/admin/wallet/withdrawals/' + withdrawal.id, 'PATCH', rejection)

      const correction = { bank: bank.bank, iban: bank.iban, holder: 'سارا احمدیان' }
      const updated = await owner.send(accounts + '/' + old, 'PATCH', correction)
      const [current] = updated.accounts
      assert.notEqual(current.id, old)
      assert.deepEqual(updated.accounts, [{ ...correction, cardLast4: '7891', id: current.id }])
      await owner.send(accounts + '/' + old, 'PATCH', bank, 404)
      await owner.send(root + '/withdrawals', 'POST', payout(old, 10_000), 404)

      const edit = accounts + '/' + current.id
      const replacement = { ...correction, iban: 'IR470541111111111111111111' }
      await owner.send(edit, 'PATCH', { ...correction, cardNumber: '' }, 400)
      await owner.send(edit, 'PATCH', replacement, 400)
      await owner.send(edit, 'PATCH', { ...replacement, cardNumber: '6221069876543211' })
      const both = await owner.send(accounts, 'POST', bank)
      const active = both.accounts.find((item) => item.iban === replacement.iban)
      assert.equal(active.cardLast4, '3211')
      await owner.send(accounts + '/' + active.id, 'PATCH', bank, 409)
      const latest = await owner.send(root)
      assert.deepEqual(latest.accounts, both.accounts)
      assert.deepEqual(latest.withdrawals[0].account, withdrawal.account)
      const settled = (await overview()).withdrawals.find((item) => item.id === withdrawal.id)
      assert.deepEqual(settled.account, withdrawal.account)
    },
  )

  await t.test('wallet payment links are unavailable', async () => {
    const { owner, root } = await workspace('no-links')
    await owner.send(root + '/links', 'POST', { amount: 900_000, requestId: randomUUID() }, 404)
    assert.ok(!('links' in (await owner.send(root))))
    const former = '/pay/' + randomUUID()
    await customer.send(former, 'GET', undefined, 404)
    await customer.send(former + '/checkout', 'POST', {}, 404)
    await customer.send(former + '/verify', 'POST', {}, 404)
  })

  await t.test(
    'holds are atomic and idempotent; rejection releases funds once and keeps its attachment private',
    async () => {
      const { owner, root, balance, fund, account } = await workspace('rose')
      const other = await workspace('iris')
      await fund(1_000_000)
      const accountId = await account()
      const request = payout(accountId, 600_000)
      const withdraw = () => owner.send(root + '/withdrawals', 'POST', request)
      const [one, two] = await Promise.all([withdraw(), withdraw()])
      assert.deepEqual(one.withdrawals, two.withdrawals)
      assert.equal(one.withdrawals.length, 1)
      const [w] = one.withdrawals
      assert.equal(w.status, 'requested')
      assert.equal(w.account.iban, bank.iban)
      await owner.send(root + '/withdrawals', 'POST', { ...request, amount: 300_000 }, 409)
      await owner.send(root + '/withdrawals', 'POST', payout(accountId, 400_001), 409)
      await owner.send(root + '/accounts/' + accountId, 'DELETE', undefined, 409)
      await owner.send(root + '/accounts/' + accountId, 'PATCH', bank, 409)
      await balance(400_000, 600_000)
      const path = '/admin/wallet/withdrawals/' + w.id
      const filePath = '/withdrawals/' + w.id + '/file'
      await admin.send(path + '/file', 'GET', undefined, 404)
      await owner.send(path, 'PATCH', approval, 403)
      await customer.send(path, 'PATCH', approval, 401)
      for (const reason of [undefined, '  ', 'ر', 'ر'.repeat(501)]) {
        await admin.send(path, 'PATCH', { ...rejection, reason }, 400)
      }
      await admin.send(
        path,
        'PATCH',
        { ...rejection, attachment: { ...image, data: 'data:image/png;base64,YWJj' } },
        400,
      )
      await balance(400_000, 600_000)
      const reject = () => admin.request(path, 'PATCH', { ...rejection, attachment: image })
      const results = await Promise.all([reject(), reject()])
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
      await admin.send(path, 'PATCH', approval, 409)
      await balance(1_000_000)
      const after = await withdraw()
      assert.equal(after.withdrawals.length, 1)
      const [rejected] = after.withdrawals
      assert.equal(rejected.status, 'rejected')
      assert.equal(rejected.reason, rejection.reason)
      assert.equal(rejected.fileName, 'note.webp')
      assert.ok(!('attachment' in rejected))
      assert.deepEqual(after.entries.map((e) => e.kind).sort(), ['deposit', 'hold', 'release'])
      assert.ok(after.entries.filter((e) => e.kind !== 'deposit').every((e) => e.referenceId === w.id))
      const file = await owner.send(root + filePath)
      assert.equal(file.name, rejected.fileName)
      assert.match(file.data, /^data:image\/webp;base64,/)
      assert.deepEqual(await admin.send(path + '/file'), file)
      await customer.send(root + filePath, 'GET', undefined, 401)
      await owner.send(path + '/file', 'GET', undefined, 403)
      await other.owner.send(root + filePath, 'GET', undefined, 404)
      await other.owner.send(other.root + filePath, 'GET', undefined, 404)
      await other.owner.send(path + '/file', 'GET', undefined, 403)
      await balance(1_000_000)
    },
  )

  await t.test(
    'competing payouts cannot overspend; only approved payouts can settle with a receipt',
    async () => {
      const { owner, root, balance, fund, account, salon } = await workspace('payout')
      const accountId = await account()
      const remove = root + '/accounts/' + accountId
      await fund(700_000)
      const compete = () => owner.request(root + '/withdrawals', 'POST', payout(accountId, 500_000))
      const results = await Promise.all([compete(), compete()])
      assert.deepEqual(results.map((r) => r.status).sort(), [201, 409])
      const { withdrawals } = await owner.send(root)
      assert.equal(withdrawals.length, 1)
      const [w] = withdrawals
      const path = '/admin/wallet/withdrawals/' + w.id
      await balance(200_000, 500_000)
      assert.equal((await admin.send('/admin')).walletPending, 1)
      await admin.send(path, 'PATCH', { ...payment, from: 'requested' }, 400)
      await admin.send(path, 'PATCH', payment, 409)
      await admin.send(path, 'PATCH', { ...approval, attachment: pdf }, 400)
      await admin.send(path, 'PATCH', approval)
      await admin.send(path, 'PATCH', approval, 409)
      await admin.send(path, 'PATCH', rejection, 409)
      await owner.send(remove, 'DELETE', undefined, 409)
      await owner.send(remove, 'PATCH', bank, 409)
      assert.equal((await admin.send('/admin')).walletPending, 1)
      assert.equal((await owner.send(root)).withdrawals[0].status, 'approved')
      await admin.send(path, 'PATCH', { ...payment, attachment: undefined }, 400)
      await admin.send(
        path,
        'PATCH',
        { ...payment, attachment: { ...pdf, data: 'data:application/pdf;base64,YWJj' } },
        400,
      )
      await admin.send(path, 'PATCH', { ...payment, attachment: receipt(2 * 1024 * 1024 + 1) }, 400)
      await balance(200_000, 500_000)

      const settle = () => admin.request(path, 'PATCH', payment)
      const receipts = await Promise.all([settle(), settle()])
      assert.deepEqual(receipts.map((r) => r.status).sort(), [200, 409])
      await admin.send(path, 'PATCH', { ...rejection, from: 'approved' }, 409)
      await balance(200_000)
      assert.equal((await admin.send('/admin')).walletPending, 0)
      const snapshot = await overview()
      const paid = snapshot.withdrawals.find((item) => item.id === w.id)
      assert.equal(paid.status, 'paid')
      assert.equal(paid.fileName, pdf.name)
      assert.ok(!('attachment' in paid))
      assert.deepEqual(
        snapshot.entries
          .filter((e) => e.salonId === salon.id)
          .map((e) => e.kind)
          .sort(),
        ['deposit', 'hold', 'withdrawal'],
      )
      const after = await owner.send(remove, 'DELETE')
      assert.deepEqual(after.accounts, [])
      assert.deepEqual(after.withdrawals[0].account, w.account)
      await owner.send(root + '/withdrawals', 'POST', payout(accountId, 10), 404)
      assert.deepEqual(await owner.send(root + '/withdrawals/' + w.id + '/file'), pdf)
      assert.deepEqual(await admin.send(path + '/file'), pdf)
      assert.notEqual(await account(), accountId)
      await balance(200_000)
    },
  )

  await t.test(
    'suspension stops new spending and collections but leaves the ledger and refunds available',
    async () => {
      const { owner, root, salon, balance, fund, account } = await workspace('paused')
      const accountId = await account()
      await fund(50_000)
      const withdraw = () => payout(accountId, 20_000)
      const { withdrawals } = await owner.send(root + '/withdrawals', 'POST', withdraw())
      const review = '/admin/wallet/withdrawals/' + withdrawals[0].id
      const suspend = (suspended) => admin.send('/admin/salons/' + salon.id, 'PATCH', { suspended })
      await suspend(true)
      await owner.send(root + '/accounts/' + accountId, 'PATCH', bank, 403)
      await admin.send(review, 'PATCH', approval, 403)
      await owner.send(root + '/withdrawals', 'POST', withdraw(), 403)
      await owner.send(root + '/deposits/checkout', 'POST', { amount: 1000, requestId: randomUUID() }, 403)
      await balance(30_000, 20_000)
      await suspend(false)
      await admin.send(review, 'PATCH', approval)
      await suspend(true)
      await owner.send(root + '/accounts/' + accountId, 'PATCH', bank, 403)
      await admin.send(review, 'PATCH', { ...rejection, from: 'approved' })
      const [resolved] = (await owner.send(root)).withdrawals
      assert.equal(resolved.status, 'rejected')
      assert.equal(resolved.fileName, null)
      await balance(50_000)
    },
  )

  await t.test('wallet spending and withdrawal compete for the same available funds', async () => {
    const { owner, root, balance, fund, account, salon } = await workspace('concurrent')
    const accountId = await account()
    await fund(30_000)
    const sms = '/salons/' + salon.id + '/sms'
    const purchase = { quantity: 100, unitPrice: 300, method: 'wallet', requestId: randomUUID() }
    const results = await Promise.all([
      owner.request(root + '/withdrawals', 'POST', payout(accountId, 30_000)),
      owner.request(sms + '/top-up', 'POST', purchase),
    ])
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409])
    const reserved = results[0].status === 201
    await balance(0, reserved ? 30_000 : 0)
    const { withdrawals, entries } = await owner.send(root)
    assert.equal(withdrawals.length, reserved ? 1 : 0)
    assert.deepEqual(entries.map((e) => e.kind).sort(), ['deposit', reserved ? 'hold' : 'sms'])
    const panel = await owner.send(sms)
    assert.equal(panel.paid, reserved ? 0 : 100)
    assert.equal(panel.payments.length, reserved ? 0 : 1)
  })
})

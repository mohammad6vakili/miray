import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { require as loadTS } from 'tsx/cjs/api'

const { editBankNumber, formatBankNumber } = loadTS('../lib/bank-numbers.ts', import.meta.url)
const { iranianBanks, findBank, bankAccountErrors } = loadTS(
  '../../../packages/contracts/index.ts',
  import.meta.url,
)

test('each selectable bank has a unique name, a local logo and a usable IBAN code', () => {
  const ids = new Set()
  for (const bank of iranianBanks) {
    assert.equal(findBank(bank.name), bank)
    assert(!ids.has(bank.id))
    ids.add(bank.id)
    assert(existsSync(new URL('../public/banks/' + bank.id + '.svg', import.meta.url)))
    assert(bank.ibanCodes.length)
    for (const code of bank.ibanCodes) assert.match(code, /^\d{3}$/)
    for (const bin of bank.cardPrefixes) assert.match(bin, /^\d{6}$/)
  }
  assert.equal(findBank('بانك ملي').id, 'melli')
  assert.equal(findBank('پارسیان').id, 'parsian')
})

test('card and IBAN inputs group Persian digits and keep leading zeros, with exactly one fixed IR prefix', () => {
  const input = 'ir۸۲ ۰۵۴۰-۱۰۲۶ ۸۰۰۲ ۰۸۱۷ ۹۰۹۰ ۰۲'
  const iban = editBankNumber('iban', input, input.length, '', 'insertFromPaste')
  assert.equal(iban.digits, '820540102680020817909002')
  assert.equal(formatBankNumber('iban', iban.digits), '۸۲ ۰۵۴۰ ۱۰۲۶ ۸۰۰۲ ۰۸۱۷ ۹۰۹۰ ۰۲')
  assert.equal(iban.caret, 30)
  assert.equal(formatBankNumber('cardNumber', '6221061234567891'), '۶۲۲۱ ۰۶۱۲ ۳۴۵۶ ۷۸۹۱')
  assert.equal(editBankNumber('cardNumber', '٦٢٢١-06', 7, '').digits, '622106')
  assert.equal(editBankNumber('iban', 'IRIR80', 6, ''), null)
  assert.equal(editBankNumber('cardNumber', '۶۲۲۱o۶', 6, ''), null)
})

test('editing across a separator deletes the intended digit and restores the cursor', () => {
  assert.deepEqual(editBankNumber('cardNumber', '۶۲۲۱۰۶', 4, '622106', 'deleteContentBackward'), {
    digits: '62206',
    caret: 3,
  })
  assert.deepEqual(editBankNumber('iban', '۸۲۰۵', 2, '8205', 'deleteContentForward'), {
    digits: '825',
    caret: 2,
  })
  assert.deepEqual(editBankNumber('cardNumber', '۶۲۲۱ ۱۰۶', 6, '622106', 'insertText'), {
    digits: '6221106',
    caret: 6,
  })
})

test('bank validation catches issuer conflicts without requiring a card for an unchanged destination', () => {
  const account = { bank: 'بانک پارسیان', iban: 'IR820540102680020817909002', holder: 'سارا احمدی' }
  const clean = { bank: '', cardNumber: '', iban: '', holder: '' }
  assert.deepEqual(bankAccountErrors({ ...account, cardNumber: '۶۲۲۱ ۰۶۱۲ ۳۴۵۶ ۷۸۹۱' }), clean)
  assert(bankAccountErrors(account).cardNumber)
  assert.deepEqual(bankAccountErrors(account, { allowStoredCard: true }), clean)
  const conflict = bankAccountErrors({ ...account, bank: 'بانک ملت', cardNumber: '6221061234567891' })
  assert(conflict.cardNumber && conflict.iban)
  assert(bankAccountErrors({ ...account, iban: 'IR' + account.iban }).iban)
  assert(bankAccountErrors({ ...account, cardNumber: '0000000000000000' }).cardNumber)
})

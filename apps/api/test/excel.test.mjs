import assert from 'node:assert/strict'
import { buffer } from 'node:stream/consumers'
import { test } from 'node:test'
import ExcelJS from 'exceljs'
import { require as loadTS } from 'tsx/cjs/api'

const { subscriptionReport } = loadTS('../src/reports/subscriptions.ts', import.meta.url)
const created = new Date('2025-03-20T21:04:56.007Z')
const salon = {
  name: '=1+2',
  plan: 'infinite',
  credit: 400000,
  expiresAt: '2025-04-20T21:04:56.007Z',
  scheduled: { plan: 'base', paymentId: 'prepaid', startsAt: '2025-04-20T21:04:56.007Z' },
}

async function readReport(records) {
  const file = await subscriptionReport(salon, records, created)
  assert.equal(file.getHeaders().disposition, 'attachment; filename="miray-subscriptions-2025-03-21.xlsx"')
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(await buffer(file.getStream()))
  assert.deepEqual(
    book.worksheets.map((sheet) => sheet.name),
    ['خلاصه', 'تراکنش‌ها'],
  )
  for (const sheet of book.worksheets) {
    assert.equal(sheet.views[0].rightToLeft, true)
    assert.equal(sheet.getCell('A2').value, salon.name)
    assert.equal(sheet.getCell('A2').type, ExcelJS.ValueType.String)
  }
  return book.worksheets
}

test('subscription workbook preserves amounts, references and Persian dates across a Tehran day boundary', async () => {
  const payment = {
    plan: 'base',
    action: 'downgrade',
    months: 1,
    amount: 1990000,
    createdAt: created,
    startsAt: salon.expiresAt,
    previousPlan: 'infinite',
    expiresAt: '2025-05-20T21:04:56.007Z',
    cancelledAt: null,
  }
  const refId = '00123456789012345678'
  const [summary, items] = await readReport([
    { ...payment, id: 'prepaid', source: 'credit', creditUsed: 1990000, refId: null },
    {
      ...payment,
      id: 'cancelled',
      source: 'zarinpal_sandbox',
      creditUsed: 400000,
      refId,
      cancelledAt: created,
    },
    {
      ...payment,
      id: 'legacy',
      source: 'test',
      creditUsed: 0,
      refId: null,
      action: null,
      startsAt: null,
      expiresAt: null,
    },
  ])
  assert.equal(items.views[0].topLeftCell, 'C5')
  assert.equal(items.autoFilter, 'A4:U7')
  assert.equal(items.getCell('B5').value, '۱۴۰۴/۰۱/۰۱   ۰۰:۳۴:۵۶')
  assert.equal(items.getCell('R5').value.toISOString(), created.toISOString())
  assert.equal(items.getColumn('R').hidden, true)
  assert.equal(items.getCell('E5').value, 'دورهٔ بعد')
  assert.equal(items.getCell('E6').value, 'لغوشده')
  assert.equal(items.getCell('J6').value, 'آنلاین')
  assert.equal(items.getCell('H6').value, 1590000)
  assert.match(items.getCell('H6').numFmt, /#,##0/)
  assert.equal(items.getCell('K6').value, refId)
  assert.equal(items.getCell('K6').numFmt, '@')
  assert.equal(items.getCell('M7').value, null)
  assert.equal(items.getCell('H7').value, 0)
  assert.equal(summary.getCell('A15').value, 'پرداخت آنلاین')
  assert.deepEqual(summary.getRow(13).values.slice(2), [3, 1, 5970000, 2390000, 1590000, 1990000, 3980000])
})

test('empty workbooks show zero totals and no fabricated transactions', async () => {
  const [summary, items] = await readReport([])
  assert.equal(summary.getCell('B13').value, 0)
  assert.equal(summary.getCell('H13').value, 0)
  assert.equal(items.autoFilter, 'A4:U4')
  assert.equal(items.getCell('A5').value, 'هنوز موردی ثبت نشده است.')
  assert.equal(items.getCell('H5').isMerged, true)
  assert.equal(items.getCell('I5').isMerged, false)
})

test('wallet subscriptions separate wallet debits from bank payments and prepaid credit', async () => {
  const [summary, items] = await readReport([
    {
      id: 'wallet-order',
      source: 'wallet',
      plan: 'base',
      action: 'renew',
      previousPlan: 'base',
      months: 1,
      amount: 1990000,
      creditUsed: 500000,
      refId: null,
      createdAt: created,
      startsAt: salon.expiresAt,
      expiresAt: '2025-05-20T21:04:56.007Z',
      cancelledAt: null,
    },
  ])
  assert.equal(summary.getCell('C15').value, 0)
  assert.equal(summary.getCell('G15').value, 1490000)
  assert.equal(summary.getCell('G15').type, ExcelJS.ValueType.Number)
  assert.equal(items.getCell('G5').value, 500000)
  assert.equal(items.getCell('H5').value, 1490000)
  assert.equal(items.getCell('J5').value, 'کیف پول سالن')
  assert.equal(items.getCell('K5').value, null)
})

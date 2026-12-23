import assert from 'node:assert/strict'
import { test } from 'node:test'
import { require as loadTS } from 'tsx/cjs/api'

const { excelContentType, excelFilename } = loadTS('../lib/excel.ts', import.meta.url)
const filename = (file, type = excelContentType) =>
  excelFilename(
    new Headers({
      'content-type': type,
      'content-disposition': 'attachment; filename="' + file + '"',
    }),
  )

test('report downloads only forward Excel files and safe workbook names', () => {
  const file = 'miray-subscriptions-2026-12-23.xlsx'
  assert.equal(filename(file), file)
  assert.equal(filename(file, excelContentType + '; charset=binary'), file)
  assert.equal(filename(file, 'application/json'), null)
  assert.equal(filename(file, 'text/plain'), null)
  assert.equal(filename('../' + file), 'miray-report.xlsx')
  assert.equal(filename('report.xlsx.exe'), 'miray-report.xlsx')
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { require as loadTS } from 'tsx/cjs/api'

const { englishDigits, persianDigits, editToman } = loadTS('../lib/numbers.ts', import.meta.url)

test('localize mixed scripts without changing leading zeros, punctuation or text', () => {
  assert.equal(persianDigits('0912 ٣۴5 ٦۷89'), '۰۹۱۲ ۳۴۵ ۶۷۸۹')
  assert.equal(persianDigits('سالن ۱۲، واحد 90'), 'سالن ۱۲، واحد ۹۰')
  for (const raw of ['00989120000000', '0123', 'yas-12.getmiray.ir']) {
    const shown = persianDigits(raw)
    assert.equal(persianDigits(shown), shown)
    assert.equal(englishDigits(shown), raw)
  }
})

test('format as Persian thousands while keeping a raw whole toman value', () => {
  for (const text of ['1990000', '1,990,000', '١ ٩٩٠ ٠٠٠', '۱٬۹۹۰٬۰۰۰']) {
    assert.deepEqual(editToman(text, text.length, null), { value: 1990000, display: '۱٬۹۹۰٬۰۰۰', caret: 9 })
  }
  assert.deepEqual(editToman('', 0, 1), { value: null, display: '', caret: 0 })
  assert.deepEqual(editToman('۰', 1, null), { value: 0, display: '۰', caret: 1 })
  for (const text of ['-100', '۱٫۲', '1.5', '1,50', '3e6', '۱۰a', '9007199254740992']) {
    assert.equal(editToman(text, text.length, null), undefined)
  }
})

test('editing near a thousands separator keeps the caret beside the edited digits', () => {
  assert.deepEqual(editToman('۱٬۲9۳۴', 4, 1234), { value: 12934, display: '۱۲٬۹۳۴', caret: 4 })
  assert.deepEqual(editToman('۱۲۳۴', 1, 1234, 'deleteContentBackward'), {
    value: 234,
    display: '۲۳۴',
    caret: 0,
  })
  assert.deepEqual(editToman('۱۲۳۴', 1, 1234, 'deleteContentForward'), {
    value: 134,
    display: '۱۳۴',
    caret: 1,
  })
})

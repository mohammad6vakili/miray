import assert from 'node:assert/strict'
import { test } from 'node:test'
import { require as loadTS } from 'tsx/cjs/api'

const { branchAddressErrors, formatBranchAddress, iranianProvinces, isIranianProvince } = loadTS(
  '../../../packages/contracts/index.ts',
  import.meta.url,
)

test('all province options can be submitted with a free-text city and street address', () => {
  assert.equal(iranianProvinces.length, 31)
  assert.equal(new Set(iranianProvinces).size, 31)
  const empty = { province: '', city: '', address: '' }
  assert.deepEqual(branchAddressErrors(empty), empty)
  for (const province of iranianProvinces) {
    assert(isIranianProvince(province))
    assert.deepEqual(branchAddressErrors({ province, city: 'نام شهر', address: 'خیابان اصلی' }), empty)
  }
  const contact = { province: 'گیلان', city: 'رشت', address: 'گلسار، پلاک ۲۲' }
  for (const key of Object.keys(contact)) {
    assert(branchAddressErrors({ ...contact, [key]: ' ' })[key])
  }
  assert(branchAddressErrors({ ...contact, province: 'رشت' }).province)
})

test('address display handles existing records and avoids repeating the province for a city of the same name', () => {
  const contact = { province: 'گیلان', city: 'رشت', address: 'گلسار' }
  assert.equal(formatBranchAddress(contact), 'گیلان، رشت، گلسار')
  assert.equal(formatBranchAddress({ ...contact, province: '' }), 'رشت، گلسار')
  assert.equal(formatBranchAddress({ province: 'تهران', city: 'تهران', address: 'ونک' }), 'تهران، ونک')
})

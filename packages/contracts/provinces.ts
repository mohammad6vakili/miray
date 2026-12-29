export const iranianProvinces: readonly string[] = [
  'آذربایجان شرقی',
  'آذربایجان غربی',
  'اردبیل',
  'اصفهان',
  'البرز',
  'ایلام',
  'بوشهر',
  'تهران',
  'چهارمحال و بختیاری',
  'خراسان جنوبی',
  'خراسان رضوی',
  'خراسان شمالی',
  'خوزستان',
  'زنجان',
  'سمنان',
  'سیستان و بلوچستان',
  'فارس',
  'قزوین',
  'قم',
  'کردستان',
  'کرمان',
  'کرمانشاه',
  'کهگیلویه و بویراحمد',
  'گلستان',
  'گیلان',
  'لرستان',
  'مازندران',
  'مرکزی',
  'هرمزگان',
  'همدان',
  'یزد',
]

export function isIranianProvince(value: unknown): value is string {
  return typeof value === 'string' && iranianProvinces.includes(value)
}

export type BranchAddress = { province: string; city: string; address: string }

// Contact details can be skipped. When an address is supplied it must be complete.
export function branchAddressErrors({ province, city, address }: BranchAddress) {
  if (!province && !city.trim() && !address.trim()) return { province: '', city: '', address: '' }
  return {
    province: isIranianProvince(province) ? '' : 'استان را از فهرست انتخاب کنید.',
    city: city.trim() ? '' : 'نام شهر را وارد کنید.',
    address: address.trim() ? '' : 'نشانی شعبه را وارد کنید.',
  }
}

export function formatBranchRegion({ province, city }: BranchAddress) {
  return [province === city ? '' : province, city].filter(Boolean).join('، ')
}

export function formatBranchAddress(value: BranchAddress) {
  return [formatBranchRegion(value), value.address].filter(Boolean).join('، ')
}

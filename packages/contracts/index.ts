import { findBank, iranianBanks } from './banks'
import type { BranchAddress } from './provinces'
export { findBank, iranianBanks, type IranianBank } from './banks'
export * from './provinces'

/** Each plan's price is the monthly fee in whole tomans. */
export const plans = [
  { id: 'base', name: 'پایه', price: 1990000, providers: 5, branches: 1, smsPerMonth: 100 },
  { id: 'pro', name: 'حرفه‌ای', price: 3990000, providers: 20, branches: 3, smsPerMonth: 300 },
  { id: 'infinite', name: 'بی‌نهایت', price: 5990000, providers: null, branches: null, smsPerMonth: 500 },
] as const
export type Plan = (typeof plans)[number]['id']
export const minimumGatewayToman = 100
export const smsUnitPrice = 300
export const smsMaxQuantity = 100_000
export function isSmsQuantity(quantity: unknown): quantity is number {
  return (
    typeof quantity === 'number' &&
    Number.isSafeInteger(quantity) &&
    quantity >= 1 &&
    quantity <= smsMaxQuantity
  )
}
export function smsTotal(quantity: number) {
  if (!isSmsQuantity(quantity)) throw new RangeError('تعداد پیامک معتبر نیست.')
  return quantity * smsUnitPrice
}
export type SmsCheckout = { status: 'redirect'; checkoutId: string; url: string } | { status: 'paid' }
export type SmsVerification = { status: 'paid' | 'failed' | 'cancelled' }
export type SmsPayment = {
  source: 'test' | 'gateway' | 'zarinpal_sandbox' | 'wallet'
  refId: string | null
  id: string
  salonId: string
  quantity: number
  unitPrice: number
  amount: number
  createdAt: string
}
export type SmsAccount = {
  free: number
  paid: number
  total: number
  allowance: number
  resetAt: string | null
  available: boolean
  gatewayAvailable: boolean
  payments: SmsPayment[]
}

export const excelContentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export const periods = [1, 3, 6, 12] as const
export type Period = (typeof periods)[number]
export function isPeriod(n: unknown): n is Period {
  return periods.some((period) => period === n)
}

export function planTotal(plan: Plan, months: number) {
  const tier = plans.find((p) => p.id === plan)
  if (!tier || !isPeriod(months)) throw new RangeError('پلن یا دورهٔ اشتراک معتبر نیست.')
  return tier.price * months
}

// Ordered from least to most inclusive. A planned feature is never a live entitlement.
export const featureCatalog = [
  {
    id: 'subdomain',
    title: 'آدرس اختصاصی روی میرای',
    group: 'مدیریت سالن',
    minimum: 'base',
    available: true,
  },
  { id: 'domain', title: 'اتصال دامنهٔ شخصی', group: 'مدیریت سالن', minimum: 'pro', available: true },
  {
    id: 'billingExport',
    title: 'خروجی اکسل سوابق اشتراک',
    group: 'مدیریت سالن',
    minimum: 'infinite',
    available: true,
  },
  { id: 'booking', title: 'نوبت‌دهی آنلاین', group: 'کارهای روزانه', minimum: 'base', available: false },
  { id: 'staff', title: 'مدیریت کارکنان', group: 'کارهای روزانه', minimum: 'base', available: true },
  { id: 'crm', title: 'پروندهٔ مشتریان', group: 'کارهای روزانه', minimum: 'base', available: false },
  {
    id: 'notifications',
    title: 'اعلان‌ها و یادآوری',
    group: 'کارهای روزانه',
    minimum: 'base',
    available: false,
  },
  { id: 'finance', title: 'حسابداری و حقوق', group: 'کارهای روزانه', minimum: 'pro', available: false },
  { id: 'inventory', title: 'انبارداری', group: 'کارهای روزانه', minimum: 'pro', available: false },
  { id: 'site', title: 'وب‌سایت سالن', group: 'فروش و رشد', minimum: 'base', available: false },
  { id: 'shop', title: 'فروشگاه آنلاین', group: 'فروش و رشد', minimum: 'pro', available: false },
  { id: 'marketing', title: 'کمپین‌های بازاریابی', group: 'فروش و رشد', minimum: 'pro', available: false },
  { id: 'academy', title: 'آکادمی و فروش دوره', group: 'فروش و رشد', minimum: 'infinite', available: false },
  { id: 'assistant', title: 'منشی تلفنی هوشمند', group: 'فروش و رشد', minimum: 'infinite', available: false },
] as const satisfies readonly {
  id: string
  title: string
  group: string
  minimum: Plan
  available: boolean
}[]

export type FeatureId = (typeof featureCatalog)[number]['id']
export const planRank = (plan: Plan) => plans.findIndex((p) => p.id === plan)

export function includesFeature(plan: Plan, feature: FeatureId) {
  const entry = featureCatalog.find((item) => item.id === feature)
  return !!entry && planRank(plan) >= planRank(entry.minimum)
}

export function withinLimit(plan: Plan, resource: 'providers' | 'branches', count: number) {
  const limit = plans.find((p) => p.id === plan)?.[resource]
  return (
    Number.isSafeInteger(count) && count >= 0 && (limit === null || (limit !== undefined && count <= limit))
  )
}

export function recommendPlan(providers: number, branches: number, features: readonly FeatureId[]): Plan {
  const tier = plans.find(
    (p) =>
      withinLimit(p.id, 'providers', providers) &&
      withinLimit(p.id, 'branches', branches) &&
      features.every((id) => includesFeature(p.id, id)),
  )
  if (!tier) throw new RangeError('نیازهای سالن را بررسی کنید.')
  return tier.id
}

export type Theme = 'light' | 'dark'
export const themeCookie = 'miray_theme'
export type User = {
  id: string
  phone: string
  name: string
  isAdmin: boolean
  avatar?: string | null
  theme?: Theme
  birthDate?: string | null
  bio?: string | null
}

export const earliestBirthDate = '1900-01-01'
export const maxBioLength = 300

export function normalizeBio(value: string) {
  return value.trim().replace(/\r\n?/g, '\n')
}

export function bioError(value: string) {
  if (normalizeBio(value).length > maxBioLength)
    return 'بیوگرافی حداکثر ' + maxBioLength.toLocaleString('fa-IR') + ' نویسه است.'
  if (value.includes('\u0000')) return 'بیوگرافی نویسهٔ نامعتبر دارد.'
  return ''
}

export function tehranDay(now = new Date()) {
  const parts = tehranCalendar.formatToParts(now)
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)!.value).join('-')
}

const tehranCalendar = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function birthDateError(value: string, today = tehranDay()) {
  if (!value) return ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < earliestBirthDate || value > today)
    return 'تاریخ تولد را بررسی کنید.'
  const date = new Date(value)
  return !Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== value
    ? 'تاریخ تولد را بررسی کنید.'
    : ''
}

export function passwordError(password: string) {
  if (!password.trim()) return 'رمز عبور را وارد کنید.'
  if (password.length < 12) return 'رمز عبور باید دست‌کم ۱۲ نویسه داشته باشد.'
  if (password.length > 128) return 'رمز عبور حداکثر ۱۲۸ نویسه است.'
  if (password.includes('\u0000')) return 'رمز عبور نویسهٔ نامعتبر دارد.'
  return ''
}
// Keep Persian half-spaces within a name and collapse ordinary word separators.
export function normalizeFullName(value: string) {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ')
}

export function fullNameError(value: string) {
  const name = normalizeFullName(value)
  if (!name) return 'نام و نام خانوادگی را وارد کنید.'
  if (name.length > 100) return 'نام و نام خانوادگی حداکثر ۱۰۰ نویسه است.'
  if (!/^[\p{L}\p{M}\u200c\u200d.'’‐‑ -]+$/u.test(name)) return 'نام و نام خانوادگی را با حروف وارد کنید.'
  const parts = name.split(' ')
  if (parts.length < 2 || parts.some((part) => !/\p{L}/u.test(part)))
    return 'نام و نام خانوادگی را با فاصله از هم بنویسید.'
  return ''
}

export const avatarSize = 192
export const avatarMaxLength = 30_000 // Keep the encoded image and its JSON envelope below the proxy limit.
export const salonSlugPattern = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/
export type SlugAvailability = { status: 'available' | 'taken' | 'reserved' }
export type Salon = BranchAddress & {
  staff?: { id: string; name: string; role: StaffRole; kind: StaffKind }
  provider?: NonNullable<Salon['staff']>
  id: string
  name: string
  logo?: string | null
  slug: string
  phone: string
  plan: Plan | null
  expiresAt: string | null
  billingRevision: string
  credit: number
  scheduled: { plan: Plan; startsAt: string; expiresAt: string; paymentId: string; amount: number } | null
  suspended: boolean
  domain: string | null
  domainStatus: 'pending' | 'active' | 'rejected' | null
  domainNote: string
}
export function salonProvider(salon?: Salon | null) {
  return salon?.provider ?? (salon?.staff?.kind === 'provider' ? salon.staff : undefined)
}

type Subscription = Pick<Salon, 'plan' | 'expiresAt' | 'suspended'>
export function activePlan(salon: Subscription, at = Date.now()): Plan | null {
  return !salon.suspended && salon.expiresAt && new Date(salon.expiresAt).getTime() > at ? salon.plan : null
}

// Saturday through Friday in Tehran local time. An empty day is closed, null means unset.
export type BranchHours = { start: string; end: string }[][]
export type Branch = BranchAddress & {
  id: string
  name: string
  phone: string
  hours: BranchHours | null
  location: BranchLocation | null
  exceptions: BranchException[]
  exceptionsVersion: number
  primary: boolean
  enabled: boolean
  active: boolean
}
export type SalonSettings = {
  salon: Salon
  description: string
  instagram: string
  telegram: string
  whatsapp: string
  preferences: SalonPreferences
  gallery: string[]
  logo: string | null
  branches: Branch[]
}

export const instagramPattern = /^(?!.*\.\.)(?!\.)(?!.*\.$)[a-zA-Z0-9._]{1,30}$/
export const branchTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/
export function isBranchHours(value: unknown): value is BranchHours {
  if (!Array.isArray(value) || value.length !== 7) return false
  for (const day of value) {
    if (!Array.isArray(day) || day.length > 2) return false
    let lastEnd = ''
    for (const shift of day) {
      if (!shift || typeof shift !== 'object' || Object.keys(shift).length !== 2) return false
      const { start, end } = shift
      if (
        typeof start !== 'string' ||
        typeof end !== 'string' ||
        !branchTime.test(start) ||
        !branchTime.test(end)
      )
        return false
      if (start >= end || start < lastEnd) return false
      lastEnd = end
    }
  }
  return true
}

export const telegramPattern = /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/
export const galleryLimit = 6
export type BranchLocation = { lat: number; lng: number }
export function isBranchLocation(value: unknown): value is BranchLocation {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2)
    return false
  const { lat, lng } = value as BranchLocation
  return Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180
}

// A range is inclusive in the salon's local calendar. No shifts means closed.
export type BranchException = { start: string; end: string; title: string; shifts: BranchHours[number] }
function civilDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false
  const day = new Date(value)
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value
}
export const branchExceptionLimit = 60
export function isBranchExceptions(value: unknown): value is BranchException[] {
  if (!Array.isArray(value) || value.length > branchExceptionLimit) return false
  let previous = ''
  for (const range of value) {
    if (!range || typeof range !== 'object' || Object.keys(range).length !== 4) return false
    const { start, end, title, shifts } = range
    if (
      !civilDay(start) ||
      !civilDay(end) ||
      start > end ||
      start <= previous ||
      typeof title !== 'string' ||
      title.length > 60 ||
      title.includes('\0') ||
      !isBranchHours([shifts, [], [], [], [], [], []])
    )
      return false
    previous = end
  }
  return true
}

export function branchScheduleOn(branch: Pick<Branch, 'hours' | 'exceptions'>, day: string) {
  if (!civilDay(day)) throw new RangeError('تاریخ معتبر نیست.')
  const special = branch.exceptions.find(({ start, end }) => start <= day && day <= end)
  const index = (new Date(day).getUTCDay() + 1) % 7
  return { shifts: special?.shifts ?? branch.hours?.[index] ?? null, special }
}

export const staffRoleLabels = {
  member: 'عضو تیم',
  reception: 'پذیرش',
  manager: 'مدیر شعبه',
} as const
export const staffKindLabels = { provider: 'خدمت‌دهنده', employee: 'کارمند' } as const
export type StaffRole = keyof typeof staffRoleLabels
export type StaffKind = keyof typeof staffKindLabels
export type StaffMember = {
  needsInitialPassword?: boolean
  id: string
  name: string
  phone: string
  kind: StaffKind
  role: StaffRole
  specialty: string
  avatar: string | null
  branchIds: string[]
  hours: BranchHours | null
  exceptions: BranchException[]
  enabled: boolean
  active: boolean
  invited: boolean
  joined: boolean
  version: number
  canSchedule: boolean
}
export type StaffRoster = {
  members: StaffMember[]
  branches: Branch[]
  providerLimit: number | null
}

// null inherits the other calendar. An explicit day off ([]) always takes precedence.
export function intersectHours(personal: BranchHours[number] | null, branch: BranchHours[number] | null) {
  if (!personal) return branch
  if (!branch) return personal
  const shifts: BranchHours[number] = []
  for (const shift of personal) {
    for (const open of branch) {
      const start = shift.start > open.start ? shift.start : open.start
      const end = shift.end < open.end ? shift.end : open.end
      if (start < end) shifts.push({ start, end })
    }
  }
  return shifts
}

export function staffScheduleOn(member: StaffMember, branch: Branch, day: string) {
  const personal = branchScheduleOn(member, day)
  const opening = branchScheduleOn(branch, day)
  const shifts =
    member.active && branch.active && member.branchIds.includes(branch.id)
      ? intersectHours(personal.shifts, opening.shifts)
      : []
  return { shifts, personal: personal.special, branch: opening.special }
}

export type SalonPreferences = {
  bookingWindowDays: number
  minimumNoticeMinutes: number
  slotMinutes: number
  depositToman: number
  reminderMinutes: number
  notifyOnBooking: boolean
}
export const preferenceChoices = {
  bookingWindowDays: [7, 14, 30, 60, 90],
  minimumNoticeMinutes: [0, 30, 60, 120, 240, 720, 1440],
  slotMinutes: [5, 10, 15, 20, 30, 45, 60],
  reminderMinutes: [0, 60, 120, 180, 360, 720, 1440, 2880],
}
export const maxDepositToman = 999_999_999
export const defaultSalonPreferences: SalonPreferences = {
  bookingWindowDays: 30,
  minimumNoticeMinutes: 60,
  slotMinutes: 15,
  depositToman: 0,
  reminderMinutes: 0,
  notifyOnBooking: false,
}
export function isSalonPreferences(value: unknown): value is SalonPreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const settings = value as SalonPreferences
  return (
    Object.keys(value).length === Object.keys(defaultSalonPreferences).length &&
    Object.entries(preferenceChoices).every(([key, choices]) =>
      choices.includes(settings[key as keyof typeof preferenceChoices]),
    ) &&
    Number.isSafeInteger(settings.depositToman) &&
    settings.depositToman >= 0 &&
    settings.depositToman <= maxDepositToman &&
    typeof settings.notifyOnBooking === 'boolean'
  )
}

export function branchCapacity(salon: Subscription, at = Date.now()) {
  const tier = plans.find(({ id }) => id === activePlan(salon, at))
  return tier ? tier.branches : 1
}

export function liveFeature(plan: Plan, feature: FeatureId) {
  return includesFeature(plan, feature) && featureCatalog.some((f) => f.id === feature && f.available)
}
export function hasFeature(salon: Subscription, feature: FeatureId, at = Date.now()) {
  // Keep the owner's login and subscription management reachable after expiry.
  if (feature === 'subdomain') return true
  const plan = activePlan(salon, at)
  return !!plan && liveFeature(plan, feature)
}
export type SubscriptionAction = 'purchase' | 'renew' | 'upgrade' | 'downgrade'
export function subscriptionAction(salon: Subscription, target: Plan, at = Date.now()): SubscriptionAction {
  const current = activePlan(salon, at)
  if (!current) return 'purchase'
  if (current === target) return 'renew'
  return planRank(target) > planRank(current) ? 'upgrade' : 'downgrade'
}
export type SubscriptionQuote = {
  id: string
  plan: Plan
  action: SubscriptionAction
  /** Zero denotes an upgrade for the remainder of the current term. */
  months: number
  startsAt: string
  expiresAt: string
  validUntil: string
  monthlyRate: number
  amount: number
  creditUsed: number
  due: number
  /** Net of all applicable subscription credit, independent of the gateway minimum. */
  walletDue: number
  previousPlan: Plan | null
  available: boolean
}
export type SalonPortal = Pick<Salon, 'id' | 'name' | 'slug'> & { suspended: boolean }
export type SalonLaunch = { origin: string; token: string }
export type SalonCreated = Salon & { launch: SalonLaunch | { origin: string; requestId: string } }
export type SalonLaunchStatus = { status: 'pending' } | { status: 'ready'; salonId: string; origin: string }

export type Session = {
  user: User
  salons: Salon[]
  tenantId: string | null
  customer?: SalonPortal
  providerMode?: boolean
  workspaceOrigin?: string
  entryRole?: SalonEntryRole
  alternateRoles?: SalonEntryRole[]
}
export const salonSetupCookie = 'miray_setup'
// Verified phone numbers can only continue onboarding until a named account exists.
export type PendingRegistration = { needsSalon: true; phone: string }
export type AuthState = Session | PendingRegistration
export type AuthStart = {
  step: 'password' | 'code' | 'password-setup'
  needsName?: boolean
  joining?: boolean
}
export type SalonEntryRole = 'owner' | 'staff' | 'provider' | 'customer'
export type SalonRoleChoice = { roles: SalonEntryRole[] }
// Workspace memberships are resolved only for the current salon host.
export function ownedSalon(session: Session) {
  return session.salons.find((salon) => !salon.staff)
}

export function canCreateSalon(session: Session) {
  return !session.user.isAdmin && !session.tenantId
}

export type SubscriptionReceipt = {
  source: 'credit' | 'wallet' | 'zarinpal_sandbox'
  plan: Plan
  action: SubscriptionAction
  salonName: string
  paid: number
  creditUsed: number
  refId: string | null
  startsAt: string
  expiresAt: string
}
export type SubscriptionPaid = { status: 'paid'; salon: Salon; receipt: SubscriptionReceipt }
export type SubscriptionCheckout = SubscriptionPaid | { status: 'redirect'; checkoutId: string; url: string }
export type SubscriptionVerification =
  SubscriptionPaid | { status: 'cancelled' | 'failed' } | { status: 'review'; refId: string }

export type Payment = {
  id: string
  salonId: string
  plan: Plan
  /** Total for the entire subscription period, stored and returned in whole tomans. */
  amount: number
  months: number
  createdAt: string
  source: 'test' | 'admin' | 'zarinpal_sandbox' | 'credit' | 'wallet'
  refId: string | null
  action: SubscriptionAction | 'grant' | null
  previousPlan: Plan | null
  startsAt: string | null
  expiresAt: string | null
  creditUsed: number
  cancelledAt: string | null
}
export type Ticket = {
  id: string
  salonId: string | null
  name: string
  phone: string
  message: string
  reply: string | null
  createdAt: string
}
export type Demo = {
  id: string
  name: string
  phone: string
  salonName: string
  time: string
  done: boolean
  createdAt: string
}
export type PaymentReview = {
  id: string
  salonId: string
  plan: Plan
  action: SubscriptionAction
  amount: number
  refId: string
  createdAt: string
}
export type AdminData = {
  profile: User
  walletPending?: number
  users: User[]
  salons: (Salon & { owner: User })[]
  payments: Payment[]
  paymentReviews: PaymentReview[]
  smsPayments: SmsPayment[]
  tickets: Ticket[]
  demos: Demo[]
}

export type WalletBalance = { available: number; held: number }
export type BankAccount = { id: string; bank: string; holder: string; iban: string; cardLast4: string | null }
export type WalletEntry = {
  id: string
  salonId: string
  kind: 'customer' | 'deposit' | 'subscription' | 'sms' | 'hold' | 'release' | 'withdrawal'
  amount: number
  referenceId: string
  description: string
  refId: string | null
  createdAt: string
}
export const withdrawalLabels = {
  requested: 'در انتظار بررسی',
  approved: 'در انتظار واریز',
  rejected: 'رد شده',
  paid: 'پرداخت شده',
} as const
export type Withdrawal = {
  id: string
  salonId: string
  amount: number
  account: BankAccount
  status: keyof typeof withdrawalLabels
  reason: string | null
  fileName: string | null
  createdAt: string
  updatedAt: string
}
export type WalletAttachment = { name: string; data: string }
export const walletFileBytes = 2 * 1024 * 1024
export const walletMaxAmount = 1_000_000_000
export const walletDepositLabels = {
  pending: 'در انتظار پرداخت',
  paid: 'واریز موفق',
  cancelled: 'لغو شده',
  failed: 'تأیید نشده',
} as const
export type WalletDeposit = {
  id: string
  amount: number
  status: keyof typeof walletDepositLabels
  refId: string | null
  createdAt: string
}
export type WalletDepositResult = Pick<WalletDeposit, 'amount' | 'refId'> & {
  status: Exclude<WalletDeposit['status'], 'pending'>
}
export type WalletDepositCheckout =
  { status: 'redirect'; checkoutId: string; url: string } | { status: 'paid'; amount: number; refId: string }
export type WalletDeposits = {
  available: number
  gatewayAvailable: boolean
  deposits: WalletDeposit[]
}
export type SalonWallet = WalletBalance & {
  accounts: BankAccount[]
  withdrawals: Withdrawal[]
  entries: WalletEntry[]
  gatewayAvailable: boolean
}
export type AdminWallet = {
  reviews?: { salonId: string; amount: number; refId: string; createdAt: string }[]
  balances: (WalletBalance & { salonId: string })[]
  withdrawals: Withdrawal[]
  entries: WalletEntry[]
}
export function normalizeIban(value: string) {
  const digits = value
    .toUpperCase()
    .replace(/[۰-۹٠-٩]/g, (c) => String(c.charCodeAt(0) & 15))
    .replace(/[\s-]/g, '')
    .replace(/^IR/, '')
  return 'IR' + digits
}

export function validIban(value: string) {
  const iban = normalizeIban(value)
  if (!/^IR\d{24}$/.test(iban) || /^0+$/.test(iban.slice(4))) return false
  const check = Number(iban.slice(2, 4))
  if (check < 2 || check > 98) return false
  let remainder = 0
  for (const digit of iban.slice(4) + '1827' + iban.slice(2, 4)) {
    remainder = (remainder * 10 + Number(digit)) % 97
  }
  return remainder === 1
}

export function normalizeCardNumber(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15)).replace(/[\s-]/g, '')
}

export function validCardNumber(value: string) {
  const digits = normalizeCardNumber(value)
  if (!/^\d{16}$/.test(digits) || /^(\d)\1+$/.test(digits)) return false
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    const weighted = Number(digits[i]) * (i % 2 === 0 ? 2 : 1)
    sum += weighted > 9 ? weighted - 9 : weighted
  }
  return sum % 10 === 0
}

export type BankAccountInput = Pick<BankAccount, 'bank' | 'holder' | 'iban'> & { cardNumber?: string }

export function bankAccountErrors(
  data: BankAccountInput,
  { allowStoredCard = false }: { allowStoredCard?: boolean } = {},
) {
  const bank = findBank(data.bank)
  const holder = data.holder.trim()
  const iban = normalizeIban(data.iban)
  const card = normalizeCardNumber(data.cardNumber ?? '')
  const errors = {
    bank: bank ? '' : 'بانک را از فهرست انتخاب کنید.',
    cardNumber: '',
    iban: '',
    holder: '',
  }

  if (data.cardNumber !== undefined || !allowStoredCard) {
    if (!card) errors.cardNumber = 'شماره کارت را وارد کنید.'
    else if (!validCardNumber(card)) errors.cardNumber = 'شماره کارت ۱۶ رقمی معتبر وارد کنید.'
    else if (bank) {
      // New prefixes are issued over time. Only reject a known, conflicting issuer.
      const prefix = card.slice(0, 6)
      const issuers = iranianBanks.filter((item) => item.cardPrefixes.includes(prefix))
      if (
        issuers.length &&
        !issuers.some((issuer) => issuer.ibanCodes.some((code) => bank.ibanCodes.includes(code)))
      ) {
        errors.cardNumber = 'شماره کارت با بانک انتخاب‌شده مطابقت ندارد.'
      }
    }
  }

  if (iban === 'IR') errors.iban = 'شماره شبا را وارد کنید.'
  else if (!validIban(data.iban)) errors.iban = 'شماره شبای معتبر ایران را وارد کنید.'
  else if (bank && !bank.ibanCodes.includes(iban.slice(4, 7))) {
    errors.iban = 'شماره شبا با بانک انتخاب‌شده مطابقت ندارد.'
  }
  if (!holder) errors.holder = 'نام صاحب حساب را وارد کنید.'
  else if (holder.length > 100 || !/\p{L}.*\p{L}/u.test(holder) || /[\u0000-\u001f]/.test(holder)) {
    errors.holder = 'نام صاحب حساب را مطابق اطلاعات بانکی بنویسید.'
  }
  return errors
}

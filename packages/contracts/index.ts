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
export type SmsPayment = {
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
  { id: 'staff', title: 'مدیریت کارکنان', group: 'کارهای روزانه', minimum: 'base', available: false },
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

export type User = { id: string; phone: string; name: string; isAdmin: boolean; avatar?: string | null }
export const avatarSize = 192
export const avatarMaxLength = 30_000 // Keep the encoded image and its JSON envelope below the proxy limit.
export const salonSlugPattern = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/
export type SlugAvailability = { status: 'available' | 'taken' | 'reserved' }
export type Salon = {
  id: string
  name: string
  logo?: string | null
  slug: string
  city: string
  address: string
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
type Subscription = Pick<Salon, 'plan' | 'expiresAt' | 'suspended'>
export function activePlan(salon: Subscription, at = Date.now()): Plan | null {
  return !salon.suspended && salon.expiresAt && new Date(salon.expiresAt).getTime() > at ? salon.plan : null
}

// Saturday through Friday in Tehran local time. An empty day is closed, null means unset.
export type BranchHours = { start: string; end: string }[][]
export type Branch = {
  id: string
  name: string
  phone: string
  city: string
  address: string
  hours: BranchHours | null
  primary: boolean
  enabled: boolean
  active: boolean
}
export type SalonSettings = {
  salon: Salon
  description: string
  instagram: string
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
  previousPlan: Plan | null
  available: boolean
}
export type Session = { user: User; salons: Salon[]; tenantId: string | null }
export type SubscriptionReceipt = {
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
  source: 'test' | 'admin' | 'zarinpal_sandbox' | 'credit'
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
  users: User[]
  salons: (Salon & { owner: User })[]
  payments: Payment[]
  paymentReviews: PaymentReview[]
  smsPayments: SmsPayment[]
  tickets: Ticket[]
  demos: Demo[]
}

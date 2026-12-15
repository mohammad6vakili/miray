/** Each plan's price is the monthly fee in whole tomans. */
export const plans = [
  { id: 'base', name: 'پایه', price: 1990000, providers: 5, branches: 1 },
  { id: 'pro', name: 'حرفه‌ای', price: 3990000, providers: 20, branches: 3 },
  { id: 'infinite', name: 'بی‌نهایت', price: 5990000, providers: null, branches: null },
] as const
export type Plan = (typeof plans)[number]['id']
export type User = { id: string; phone: string; name: string; isAdmin: boolean }
export const salonSlugPattern = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/
export type SlugAvailability = { status: 'available' | 'taken' | 'reserved' }
export type Salon = {
  id: string
  name: string
  slug: string
  city: string
  address: string
  phone: string
  plan: Plan | null
  expiresAt: string | null
  suspended: boolean
  domain: string | null
  domainStatus: 'pending' | 'active' | 'rejected' | null
  domainNote: string
}
export type Session = { user: User; salons: Salon[]; tenantId: string | null }
export type Payment = {
  id: string
  salonId: string
  plan: Plan
  /** Total for the entire subscription period, stored and returned in whole tomans. */
  amount: number
  months: number
  createdAt: string
  source: 'test' | 'admin'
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
export type AdminData = {
  users: User[]
  salons: (Salon & { owner: User })[]
  payments: Payment[]
  tickets: Ticket[]
  demos: Demo[]
}

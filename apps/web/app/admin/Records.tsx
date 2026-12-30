import Link from 'next/link'
import { useState } from 'react'
import {
  ArrowUpLeft,
  ChevronLeft,
  CircleCheck,
  Globe,
  MessagesSquare,
  Store,
  Users,
  PhoneCall,
  Wallet,
} from 'lucide-react'
import {
  activePlan,
  hasFeature,
  persianDigits,
  plans,
  type AdminData,
  type Payment,
  type Salon,
  type SmsPayment,
  type User,
} from '@/lib/api'
import { Badge, Table, Toolbar, date, normalize, number, type Row } from './ui'
import styles from './admin.module.css'

export type RecordView = 'salons' | 'payments' | 'users' | 'domains' | 'consultations' | 'tickets'
export type Detail = { type: RecordView | 'smsPayment' | 'paymentReview'; id: string }
type Props = { data: AdminData; open: (detail: Detail) => void }
type Item = Row & { status: string; terms: string; sms?: SmsPayment }
type Listing = { headings: string[]; placeholder: string; filters: string[]; items: Item[] }

export function planName(plan: Salon['plan']) {
  return plans.find((p) => p.id === plan)?.name ?? 'بدون اشتراک'
}

const paymentTypes = {
  purchase: 'خرید',
  renew: 'تمدید',
  upgrade: 'ارتقا',
  downgrade: 'کاهش پلن',
  grant: 'ثبت توسط مدیر',
  sms: 'شارژ پنل پیامک',
}

export function paymentType(payment: Payment | SmsPayment) {
  if ('quantity' in payment) return paymentTypes.sms
  if (payment.source === 'admin') return paymentTypes.grant
  return payment.action ? paymentTypes[payment.action] : 'ثبت اشتراک'
}

export function paymentSource(payment: Payment | SmsPayment) {
  if (payment.source === 'wallet') return 'کیف پول سالن'
  if (payment.source === 'zarinpal_sandbox' || payment.source === 'gateway') return 'آنلاین'
  if (payment.source === 'credit') return 'اعتبار اشتراک'
  return 'بدون برداشت وجه'
}

export function paymentTerm(payment: Payment) {
  return payment.action === 'upgrade' ? 'باقی‌ماندهٔ دوره' : number(payment.months) + ' ماه'
}

function salonPlan(salon: Salon) {
  return (
    <span>
      {planName(salon.plan)}
      {salon.scheduled && <small>پلن بعدی {planName(salon.scheduled.plan)}</small>}
    </span>
  )
}

export function status(salon: Salon) {
  if (salon.suspended) return 'تعلیق شده'
  if (!salon.plan || !salon.expiresAt) return 'بدون اشتراک'
  return activePlan(salon) ? 'فعال' : 'منقضی'
}

export function salonStatus(salon: Salon) {
  const state = status(salon)
  return <Badge tone={state === 'فعال' ? 'green' : salon.suspended ? 'red' : 'neutral'}>{state}</Badge>
}

export const domains = { pending: 'در انتظار بررسی', active: 'تأیید شده', rejected: 'رد شده' }
export const userRole = (user: User, owner: boolean) =>
  user.isAdmin ? 'مدیر میرای' : owner ? 'مالک سالن' : 'کاربر'
export const mobile = (phone: string) => <bdi dir="ltr">{persianDigits(phone)}</bdi>

export function SalonName({ salon }: { salon: Salon }) {
  return (
    <span className={styles.name}>
      <span aria-hidden="true">{salon.name.charAt(0)}</span>
      <span>
        {salon.name}
        <small dir="ltr">{salon.slug}.getmiray.ir</small>
      </span>
    </span>
  )
}

export function Overview({ data, open }: Props) {
  const metrics = [
    { title: 'کل سالن‌ها', key: 'salons', amount: data.salons.length, Icon: Store },
    {
      title: 'اشتراک‌های فعال',
      key: 'salons',
      filter: 'فعال',
      amount: data.salons.filter((s) => status(s) === 'فعال').length,
      Icon: CircleCheck,
    },
    { title: 'کاربران', key: 'users', amount: data.users.length, Icon: Users },
  ]
  const queue = [
    {
      title: 'برداشت از کیف پول',
      Icon: Wallet,
      key: 'wallet',
      filter: 'pending',
      amount: data.walletPending ?? 0,
    },
    {
      title: 'درخواست مشاوره',
      Icon: PhoneCall,
      key: 'consultations',
      filter: 'پیگیری نشده',
      amount: data.demos.filter((d) => !d.done).length,
    },
    {
      title: 'دامنهٔ جدید',
      Icon: Globe,
      key: 'domains',
      filter: domains.pending,
      amount: data.salons.filter((s) => s.domainStatus === 'pending').length,
    },
    {
      title: 'پیام جدید',
      Icon: MessagesSquare,
      key: 'tickets',
      filter: 'جدید',
      amount: data.tickets.filter((t) => !t.reply).length,
    },
  ]
  return (
    <>
      <section className={styles.metrics} aria-label="آمار کلی">
        {metrics.map(({ key, title, amount, Icon, filter }) => (
          <Link
            key={title}
            className={styles.metric}
            href={{ pathname: '/admin', query: filter ? { tab: key, filter } : { tab: key } }}
          >
            <span className={styles.metricIcon}>
              <Icon size={21} />
            </span>
            <span>
              {title}
              <strong>{number(amount)}</strong>
            </span>
            <ArrowUpLeft size={17} />
          </Link>
        ))}
      </section>
      <div className={styles.overview}>
        <section className={styles.panel}>
          <header className={styles.panelTitle}>
            <h2>تازه‌ترین سالن‌ها</h2>
            <Link className={styles.link} href="/admin?tab=salons">
              مشاهده همه <ChevronLeft size={15} />
            </Link>
          </header>
          <Table
            headings={['سالن', 'پلن', 'وضعیت']}
            rows={data.salons.slice(0, 5).map((s) => ({
              key: s.id,
              cells: [<SalonName salon={s} key="name" />, salonPlan(s), salonStatus(s)],
              action: (
                <button className={styles.link} onClick={() => open({ type: 'salons', id: s.id })}>
                  جزئیات
                </button>
              ),
            }))}
          />
        </section>
        <section className={styles.panel}>
          <header className={styles.panelTitle}>
            <h2>نیاز به پیگیری</h2>
          </header>
          <div className={styles.queue}>
            {queue.map(({ key, title, amount, Icon, filter }) => (
              <Link key={key} href={{ pathname: '/admin', query: { tab: key, filter } }}>
                <Icon size={19} />
                <span>{title}</span>
                <b>{number(amount)}</b>
                <ChevronLeft size={16} />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}

function list({ data, open, view }: Props & { view: RecordView }): Listing {
  const salons = new Map(data.salons.map((s) => [s.id, s]))
  function action(id: string, title = 'جزئیات', type: Detail['type'] = view) {
    return (
      <button className={styles.link} onClick={() => open({ type, id })}>
        {title}
        <ChevronLeft size={15} />
      </button>
    )
  }
  switch (view) {
    case 'salons':
      return {
        headings: ['سالن', 'مالک', 'پلن', 'پایان دوره', 'وضعیت'],
        placeholder: 'نام سالن، مالک یا شماره موبایل',
        filters: ['فعال', 'منقضی', 'بدون اشتراک', 'تعلیق شده'],
        items: data.salons.map((s) => ({
          key: s.id,
          terms: [s.name, s.owner.name, s.slug, s.owner.phone, s.phone, s.province, s.city, s.domain].join(
            ' ',
          ),
          status: status(s),
          action: action(s.id, 'مدیریت'),
          cells: [
            <SalonName key="name" salon={s} />,
            <span key="owner">
              {s.owner.name}
              <small>{mobile(s.owner.phone)}</small>
            </span>,
            salonPlan(s),
            date(s.expiresAt),
            salonStatus(s),
          ],
        })),
      }
    case 'users': {
      const owned = new Map<string, string[]>()
      for (const salon of data.salons) {
        const names = owned.get(salon.owner.id) ?? []
        names.push(salon.name)
        owned.set(salon.owner.id, names)
      }
      return {
        headings: ['نام', 'موبایل', 'نقش', 'سالن‌های ثبت‌شده'],
        placeholder: 'نام، شماره موبایل یا نام سالن',
        filters: ['کاربر', 'مالک سالن', 'مدیر میرای'],
        items: data.users.map((u) => {
          const salonName = owned.get(u.id)?.join('، ')
          const role = userRole(u, !!salonName)
          return {
            key: u.id,
            status: role,
            terms: [u.name, u.phone, salonName].join(' '),
            action: action(u.id),
            cells: [u.name, mobile(u.phone), role, salonName || '—'],
          }
        }),
      }
    }
    case 'payments': {
      const reviews: Item[] = data.paymentReviews.map((payment) => {
        const s = salons.get(payment.salonId)
        return {
          key: 'review-' + payment.id,
          status: 'نیازمند بررسی',
          terms: [
            s?.name,
            s?.slug,
            s?.owner.phone,
            payment.id,
            payment.refId,
            planName(payment.plan),
            paymentTypes[payment.action],
          ].join(' '),
          action: action(payment.id, 'بررسی', 'paymentReview'),
          cells: [
            s?.name,
            <Badge key="review" tone="amber">
              نیازمند بررسی
            </Badge>,
            <span key="plan">
              {paymentTypes[payment.action]} · {planName(payment.plan)}
              <small>کد پیگیری {persianDigits(payment.refId)}</small>
            </span>,
            <span key="amount">
              {number(payment.amount)}
              <small>آنلاین</small>
            </span>,
            date(payment.createdAt),
          ],
        }
      })
      const transactions = [...data.payments, ...data.smsPayments].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      )
      const posted = transactions.map((p) => {
        const s = salons.get(p.salonId)
        const type = paymentType(p)
        const sms = 'quantity' in p
        const cancelled = !sms && p.cancelledAt
        const scheduled = !sms && s?.scheduled?.paymentId === p.id
        return {
          key: sms ? 'sms-' + p.id : p.id,
          sms: sms ? p : undefined,
          status: cancelled ? 'لغو شده' : type,
          terms: [
            s?.name,
            s?.slug,
            p.id,
            s?.owner.phone,
            type,
            sms ? 'sms' : planName(p.plan),
            paymentSource(p),
            p.refId,
          ].join(' '),
          action: action(p.id, 'جزئیات', sms ? 'smsPayment' : 'payments'),
          cells: [
            s?.name,
            <span key="type">
              {type}
              {cancelled ? <small>لغو شده</small> : scheduled && <small>در انتظار شروع</small>}
            </span>,
            <span key="description">
              {sms ? number(p.quantity) + ' پیامک' : planName(p.plan)}
              <small>{sms ? 'هر پیامک ' + number(p.unitPrice) + ' تومان' : paymentTerm(p)}</small>
            </span>,
            <span key="value">
              {number(p.amount)}
              <small>{cancelled ? 'برگشت به اعتبار' : paymentSource(p)}</small>
            </span>,
            date(p.createdAt),
          ],
        }
      })
      const items = [...reviews, ...posted]
      return {
        headings: ['سالن', 'نوع تراکنش', 'شرح', 'ارزش (تومان)', 'تاریخ ثبت'],
        placeholder: 'سالن، کد پیگیری یا شناسهٔ تراکنش',
        filters: [...new Set(items.map((item) => item.status))],
        items,
      }
    }
    case 'consultations':
      return {
        headings: ['درخواست‌کننده', 'سالن', 'زمان ترجیحی تماس', 'تاریخ', 'وضعیت'],
        placeholder: 'نام، سالن یا شماره موبایل',
        filters: ['پیگیری نشده', 'پیگیری شده'],
        items: data.demos.map((d) => {
          const state = d.done ? 'پیگیری شده' : 'پیگیری نشده'
          return {
            key: d.id,
            status: state,
            terms: [d.name, d.phone, d.salonName].join(' '),
            action: action(d.id, d.done ? 'جزئیات' : 'پیگیری'),
            cells: [
              <span key="name">
                {d.name}
                <small>{mobile(d.phone)}</small>
              </span>,
              d.salonName || '—',
              d.time || '—',
              date(d.createdAt),
              <Badge key="state" tone={d.done ? 'green' : 'amber'}>
                {state}
              </Badge>,
            ],
          }
        }),
      }
    case 'domains':
      return {
        headings: ['دامنه', 'سالن', 'مالک', 'وضعیت'],
        placeholder: 'جست‌وجوی دامنه یا سالن',
        filters: Object.values(domains),
        items: data.salons
          .filter((s) => s.domain && s.domainStatus)
          .map((s) => {
            const state = domains[s.domainStatus!]
            const disabled = s.domainStatus === 'active' && !hasFeature(s, 'domain')
            return {
              key: s.id,
              status: state,
              terms: [s.name, s.slug, s.domain, s.owner.phone].join(' '),
              action: action(s.id, s.domainStatus === 'pending' ? 'بررسی' : 'جزئیات'),
              cells: [
                <bdi key="domain" dir="ltr">
                  {s.domain}
                </bdi>,
                s.name,
                mobile(s.owner.phone),
                <span key="state">
                  <Badge
                    tone={
                      disabled || s.domainStatus === 'pending'
                        ? 'amber'
                        : s.domainStatus === 'active'
                          ? 'green'
                          : 'red'
                    }
                  >
                    {state}
                  </Badge>
                  {disabled && <small>اتصال غیرفعال</small>}
                </span>,
              ],
            }
          }),
      }
    case 'tickets':
      return {
        headings: ['فرستنده', 'پیام', 'تاریخ', 'وضعیت'],
        placeholder: 'نام، شماره موبایل یا متن پیام',
        filters: ['جدید', 'رسیدگی شده'],
        items: data.tickets.map((t) => {
          const state = t.reply ? 'رسیدگی شده' : 'جدید'
          return {
            key: t.id,
            status: state,
            terms: [t.phone, t.name, t.message].join(' '),
            action: action(t.id, t.reply ? 'جزئیات' : 'رسیدگی'),
            cells: [
              <span key="name">
                {t.name}
                <small>{mobile(t.phone)}</small>
              </span>,
              <span key="message" className={styles.truncate}>
                {t.message}
              </span>,
              date(t.createdAt),
              <Badge key="state" tone={t.reply ? 'neutral' : 'amber'}>
                {state}
              </Badge>,
            ],
          }
        }),
      }
  }
}

export function Records(props: Props & { view: RecordView; initialFilter?: string }) {
  const listing = list(props)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState(listing.filters.find((f) => f === props.initialFilter) ?? '')
  const [limit, setLimit] = useState(25)
  const query = normalize(search)
  const matches = listing.items.filter(
    (item) => (!filter || item.status === filter) && (!query || normalize(item.terms).includes(query)),
  )
  return (
    <section className={styles.panel}>
      <Toolbar
        search={search}
        filter={filter}
        filters={listing.filters}
        count={matches.length}
        placeholder={listing.placeholder}
        setSearch={(v) => {
          setSearch(v)
          setLimit(25)
        }}
        setFilter={(v) => {
          setFilter(v)
          setLimit(25)
        }}
      />
      {filter === paymentTypes.sms && matches.length > 0 && (
        <div className={styles.smsTotal} aria-live="polite">
          <span>مجموع شارژ پیامک</span>
          <strong>{number(matches.reduce((sum, item) => sum + (item.sms?.quantity ?? 0), 0))} پیامک</strong>
          <strong>{number(matches.reduce((sum, item) => sum + (item.sms?.amount ?? 0), 0))} تومان</strong>
        </div>
      )}
      <Table
        filtered={!!(query || filter)}
        rows={matches.slice(0, limit)}
        headings={listing.headings}
        reset={() => {
          setSearch('')
          setFilter('')
        }}
      />
      {matches.length > limit && (
        <div className={styles.more}>
          <button className={styles.secondary} onClick={() => setLimit(limit + 25)}>
            نمایش بیشتر
          </button>
        </div>
      )}
    </section>
  )
}

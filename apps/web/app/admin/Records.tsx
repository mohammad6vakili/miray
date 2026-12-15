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
} from 'lucide-react'
import { persianDigits, plans, type AdminData, type Salon, type User } from '@/lib/api'
import { Badge, Table, Toolbar, date, normalize, number, type Row } from './ui'
import styles from './admin.module.css'

export type RecordView = 'salons' | 'payments' | 'users' | 'domains' | 'consultations' | 'tickets'
export type Detail = { type: RecordView; id: string }
type Props = { data: AdminData; open: (detail: Detail) => void }
type Item = Row & { status: string; terms: string }
type Listing = { headings: string[]; placeholder: string; filters: string[]; items: Item[] }

export function planName(plan: Salon['plan']) {
  return plans.find((p) => p.id === plan)?.name ?? 'بدون اشتراک'
}

export function status(salon: Salon) {
  if (salon.suspended) return 'تعلیق شده'
  if (!salon.plan || !salon.expiresAt) return 'بدون اشتراک'
  return new Date(salon.expiresAt).getTime() > Date.now() ? 'فعال' : 'منقضی'
}

export function salonStatus(salon: Salon) {
  const state = status(salon)
  return <Badge tone={state === 'فعال' ? 'green' : salon.suspended ? 'red' : 'neutral'}>{state}</Badge>
}

export const domains = { pending: 'در انتظار بررسی', active: 'تأیید شده', rejected: 'رد شده' }
export const userRole = (user: User) => (user.isAdmin ? 'مدیر میرای' : 'کاربر')
export const mobile = (phone: string) => <bdi dir="ltr">{persianDigits(phone)}</bdi>

function SalonName({ salon }: { salon: Salon }) {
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
              cells: [<SalonName salon={s} key="name" />, planName(s.plan), salonStatus(s)],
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
  function action(id: string, title = 'جزئیات') {
    return (
      <button className={styles.link} onClick={() => open({ type: view, id })}>
        {title}
        <ChevronLeft size={15} />
      </button>
    )
  }
  switch (view) {
    case 'salons':
      return {
        headings: ['سالن', 'مالک', 'پلن', 'پایان اشتراک', 'وضعیت'],
        placeholder: 'نام سالن، مالک یا شماره موبایل',
        filters: ['فعال', 'منقضی', 'بدون اشتراک', 'تعلیق شده'],
        items: data.salons.map((s) => ({
          key: s.id,
          terms: [s.name, s.owner.name, s.slug, s.owner.phone, s.phone, s.city, s.domain].join(' '),
          status: status(s),
          action: action(s.id, 'مدیریت'),
          cells: [
            <SalonName key="name" salon={s} />,
            <span key="owner">
              {s.owner.name}
              <small>{mobile(s.owner.phone)}</small>
            </span>,
            planName(s.plan),
            date(s.expiresAt),
            salonStatus(s),
          ],
        })),
      }
    case 'users': {
      const owned = new Map<string, number>()
      for (const s of data.salons) owned.set(s.owner.id, (owned.get(s.owner.id) ?? 0) + 1)
      return {
        headings: ['نام', 'موبایل', 'نقش', 'تعداد سالن‌ها'],
        placeholder: 'نام یا شماره موبایل',
        filters: ['کاربر', 'مدیر میرای'],
        items: data.users.map((u) => ({
          key: u.id,
          status: userRole(u),
          terms: u.name + ' ' + u.phone,
          action: action(u.id),
          cells: [u.name || 'بدون نام', mobile(u.phone), userRole(u), number(owned.get(u.id) ?? 0)],
        })),
      }
    }
    case 'payments':
      return {
        headings: ['سالن', 'پلن', 'مدت', 'ارزش اشتراک (تومان)', 'نوع', 'تاریخ'],
        placeholder: 'نام سالن یا شناسه تراکنش',
        filters: ['بدون برداشت وجه', 'توسط مدیر'],
        items: data.payments.map((p) => {
          const s = salons.get(p.salonId)
          const source = p.source === 'admin' ? 'توسط مدیر' : 'بدون برداشت وجه'
          return {
            key: p.id,
            status: source,
            terms: [s?.name, s?.slug, p.id, s?.owner.phone].join(' '),
            action: action(p.id),
            cells: [
              s?.name,
              planName(p.plan),
              number(p.months) + ' ماه',
              number(p.amount),
              source,
              date(p.createdAt),
            ],
          }
        }),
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
                <Badge
                  key="state"
                  tone={
                    s.domainStatus === 'active' ? 'green' : s.domainStatus === 'pending' ? 'amber' : 'red'
                  }
                >
                  {state}
                </Badge>,
              ],
            }
          }),
      }
    case 'tickets':
      return {
        headings: ['فرستنده', 'مبدأ', 'پیام', 'تاریخ', 'وضعیت'],
        placeholder: 'نام، شماره موبایل یا متن پیام',
        filters: ['جدید', 'رسیدگی شده'],
        items: data.tickets.map((t) => {
          const source = t.salonId ? salons.get(t.salonId)?.name : 'تماس با ما'
          const state = t.reply ? 'رسیدگی شده' : 'جدید'
          return {
            key: t.id,
            status: state,
            terms: [t.phone, t.name, t.message, source].join(' '),
            action: action(t.id, t.reply ? 'جزئیات' : 'رسیدگی'),
            cells: [
              <span key="name">
                {t.name}
                <small>{mobile(t.phone)}</small>
              </span>,
              source,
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

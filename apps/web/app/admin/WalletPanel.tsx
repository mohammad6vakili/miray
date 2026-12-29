import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ChevronLeft, Banknote, Hourglass, Wallet } from 'lucide-react'
import {
  api,
  persianDigits,
  withdrawalLabels,
  type AdminData,
  type AdminWallet,
  type WalletEntry,
  type Withdrawal,
} from '@/lib/api'
import { BankName } from '@/components/BankIdentity'
import { BackLink } from '@/components/BackLink'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import { SalonName, mobile } from './Records'
import { WithdrawalDialog, WithdrawalStatus, type UpdateWallet } from './WithdrawalDialog'
import { Alert, date, dateTime, Details, Dialog, normalize, number, Table, Toolbar, type Row } from './ui'
import styles from './admin.module.css'
import s from './wallet.module.css'

const balancesDestination = { href: '/admin?tab=wallet&view=balances', label: 'بازگشت به موجودی همه سالن‌ها' }
const views = {
  withdrawals: 'درخواست‌های برداشت',
  balances: 'موجودی سالن‌ها',
  entries: 'گردش حساب',
  customer: 'پرداخت مشتریان',
}
type View = keyof typeof views
const kinds = {
  customer: 'پرداخت مشتری',
  deposit: 'واریز مستقیم سالن',
  subscription: 'اشتراک',
  sms: 'شارژ پیامک',
  hold: 'رزرو مبلغ برداشت',
  release: 'آزادسازی مبلغ',
  withdrawal: 'واریز به حساب بانکی',
} satisfies Record<WalletEntry['kind'], string>
const effects = {
  customer: 'افزایش موجودی',
  deposit: 'افزایش موجودی',
  subscription: 'کسر از موجودی',
  sms: 'کسر از موجودی',
  hold: 'انتقال به مبلغ رزرو شده',
  release: 'بازگشت به موجودی قابل برداشت',
  withdrawal: 'کسر از مبلغ رزرو شده',
}
const pending = 'نیاز به اقدام'
const isPending = (w: Withdrawal) => w.status === 'requested' || w.status === 'approved'
const nonzero = 'دارای موجودی'
const held = 'دارای مبلغ رزرو شده'

function WalletTableSkeleton({ headings, filter }: { headings: string[]; filter: boolean }) {
  const rows = [94, 74].map((width) => ({
    key: String(width),
    cells: headings.map((heading, index) =>
      index === 0 ? (
        <div className={styles.name} key={heading}>
          <Skeleton width={33} height={33} radius="50%" />
          <span>
            <Skeleton width={width} />
            <small>
              <Skeleton width={68} />
            </small>
          </span>
        </div>
      ) : (
        <Skeleton key={heading} width={index % 2 ? 68 : width} />
      ),
    ),
    action: <Skeleton width={52} />,
  }))
  return (
    <SkeletonGroup className={s.pendingTable} label="در حال دریافت اطلاعات کیف پول">
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Skeleton width="60%" />
        </div>
        {filter && (
          <div className={styles.filter}>
            <Skeleton height="var(--control-height)" radius="var(--control-radius)" />
          </div>
        )}
        <Skeleton className={styles.count} width={51} />
      </div>
      <Table headings={headings} rows={rows} />
    </SkeletonGroup>
  )
}

type Props = {
  data: AdminData
  salonId: string | null
  fromSalon: boolean
  initialView: 'balances' | 'withdrawals'
  pendingOnly: boolean
  busy: boolean
  refresh: () => Promise<void>
  update: UpdateWallet
}

export function WalletPanel({
  data,
  salonId,
  fromSalon,
  initialView,
  pendingOnly,
  busy,
  refresh,
  update,
}: Props) {
  const [result, setResult] = useState<{ data: AdminData; wallet?: AdminWallet }>()
  const [view, setView] = useState<View>(salonId ? 'entries' : initialView)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState(pendingOnly && view === 'withdrawals' ? pending : '')
  const [limit, setLimit] = useState(25)
  const [selected, setSelected] = useState<Withdrawal | WalletEntry>()
  useEffect(() => {
    const request = new AbortController()
    setSelected(undefined)
    api<AdminWallet>('/admin/wallet', 'GET', undefined, request.signal)
      .then((wallet) => {
        if (!request.signal.aborted) setResult({ data, wallet })
      })
      .catch(() => {
        if (!request.signal.aborted) setResult({ data })
      })
    return () => request.abort()
  }, [data])

  const wallet = result?.wallet
  const refreshing = result?.data !== data
  if (!wallet && !refreshing && !busy)
    return (
      <>
        <Alert>اطلاعات کیف پول دریافت نشد.</Alert>
        <button type="button" className={styles.secondary} disabled={busy} onClick={refresh}>
          تلاش دوباره
        </button>
      </>
    )

  const salons = new Map(data.salons.map((salon) => [salon.id, salon]))
  const salon = salonId ? salons.get(salonId) : undefined
  if (salonId && !salon)
    return (
      <div className={s.scope}>
        <BackLink {...balancesDestination} />
        <Alert>سالن پیدا نشد.</Alert>
      </div>
    )

  const visible = (item: { salonId: string }) => !salon || item.salonId === salon.id
  const balances = (wallet?.balances ?? [])
    .filter(visible)
    .sort(
      (a, b) =>
        b.held - a.held ||
        b.available - a.available ||
        (salons.get(a.salonId)?.name || '').localeCompare(salons.get(b.salonId)?.name || '', 'fa'),
    )
  const withdrawals = wallet?.withdrawals.filter(visible) ?? []
  const reviews = wallet?.reviews?.filter(visible) ?? []
  const available = balances.reduce((total, b) => total + b.available, 0)
  const reserved = balances.reduce((total, b) => total + b.held, 0)
  const waiting = withdrawals.filter(isPending).length
  const query = normalize(search).replace(/[,٬]/g, '')
  const matches = (id: string, ...terms: (string | number | null)[]) => {
    if (!query) return true
    const item = salons.get(id)
    return normalize(
      [item?.name, item?.slug, item?.owner.name, item?.owner.phone, ...terms].join(' '),
    ).includes(query)
  }
  const salonName = (id: string) => {
    const item = salons.get(id)
    return item ? <SalonName key="salon" salon={item} /> : 'سالن نامشخص'
  }

  function reset() {
    setSearch('')
    setFilter('')
    setLimit(25)
  }

  function listing(): {
    filters: string[]
    headings: string[]
    placeholder: string
    count: number
    rows: Row[]
  } {
    if (view === 'balances') {
      const items = balances.filter(
        (b) => (!filter || (filter === held ? b.held > 0 : b.held + b.available > 0)) && matches(b.salonId),
      )
      return {
        filters: [nonzero, held],
        headings: ['سالن', 'موبایل مالک', 'قابل برداشت (تومان)', 'رزرو شده (تومان)', 'مجموع (تومان)'],
        placeholder: 'نام سالن، مالک یا موبایل',
        count: items.length,
        rows: items.slice(0, limit).map((b) => {
          const owner = salons.get(b.salonId)?.owner
          return {
            key: b.salonId,
            cells: [
              salonName(b.salonId),
              owner ? mobile(owner.phone) : '—',
              number(b.available),
              number(b.held),
              number(b.available + b.held),
            ],
            action: (
              <Link
                className={styles.link}
                href={{ pathname: '/admin', query: { tab: 'wallet', salon: b.salonId } }}
              >
                گردش حساب <ChevronLeft size={15} />
              </Link>
            ),
          }
        }),
      }
    }
    if (view === 'withdrawals') {
      const items = withdrawals
        .filter(
          (w) =>
            (!filter || (filter === pending ? isPending(w) : filter === withdrawalLabels[w.status])) &&
            matches(w.salonId, w.account.bank, w.account.holder, w.account.iban, w.id, w.amount),
        )
        .sort((a, b) => Number(isPending(b)) - Number(isPending(a)))
      return {
        filters: [pending, ...Object.values(withdrawalLabels)],
        headings: ['سالن', 'مبلغ (تومان)', 'حساب مقصد', 'تاریخ درخواست', 'وضعیت'],
        placeholder: 'سالن، صاحب حساب یا شماره شبا',
        count: items.length,
        rows: items.slice(0, limit).map((w) => ({
          key: w.id,
          cells: [
            salonName(w.salonId),
            <strong key="amount">{number(w.amount)}</strong>,
            <span key="account">
              {w.account.holder}
              <small>
                <BankName bank={w.account.bank} size={18} /> ·{' '}
                <bdi dir="ltr">•••• {persianDigits(w.account.iban.slice(-4))}</bdi>
              </small>
            </span>,
            date(w.createdAt),
            <WithdrawalStatus key="status" status={w.status} />,
          ],
          action: (
            <button
              type="button"
              disabled={busy || refreshing}
              className={styles.link}
              onClick={() => setSelected(w)}
            >
              {w.status === 'requested' ? 'بررسی' : w.status === 'approved' ? 'ثبت واریز' : 'جزئیات'}
              <ChevronLeft size={15} />
            </button>
          ),
        })),
      }
    }
    const customer = view === 'customer'
    const items = (wallet?.entries ?? []).filter(
      (e) =>
        visible(e) &&
        (!customer || e.kind === 'customer') &&
        (!filter || filter === kinds[e.kind]) &&
        matches(e.salonId, e.description, e.refId, e.referenceId, e.id, e.amount),
    )
    return {
      filters: customer ? [] : Object.values(kinds),
      headings: ['سالن', customer ? 'شرح پرداخت' : 'نوع گردش', 'مبلغ (تومان)', 'کد پیگیری', 'تاریخ ثبت'],
      placeholder: 'سالن، شرح یا کد پیگیری',
      count: items.length,
      rows: items.slice(0, limit).map((e) => ({
        key: e.id,
        cells: [
          salonName(e.salonId),
          customer ? (
            <span className={styles.truncate} key="description">
              {e.description || kinds[e.kind]}
            </span>
          ) : (
            <span key="kind">
              {kinds[e.kind]}
              <small>{effects[e.kind]}</small>
            </span>
          ),
          number(e.amount),
          e.refId ? (
            <bdi key="ref" dir="ltr">
              {persianDigits(e.refId)}
            </bdi>
          ) : (
            '—'
          ),
          date(e.createdAt),
        ],
        action: (
          <button type="button" className={styles.link} onClick={() => setSelected(e)}>
            جزئیات <ChevronLeft size={15} />
          </button>
        ),
      })),
    }
  }
  const { filters, headings, placeholder, count, rows } = listing()
  const linked =
    selected && 'kind' in selected
      ? withdrawals.find((w) => w.id === selected.referenceId && w.salonId === selected.salonId)
      : undefined
  const current = selected && salons.get(selected.salonId)

  return (
    <>
      {salon && (
        <div className={s.scope}>
          {fromSalon ? (
            <BackLink
              href={'/admin?tab=salons&detail=' + encodeURIComponent(salon.id)}
              label="بازگشت به جزئیات سالن"
            />
          ) : (
            <BackLink {...balancesDestination} />
          )}
          <SalonName salon={salon} />
        </div>
      )}
      <section className={s.totals} aria-label={salon ? 'موجودی کیف پول سالن' : 'موجودی همه سالن‌ها'}>
        {[
          { label: 'موجودی کل', amount: available + reserved, Icon: Wallet },
          { label: 'قابل برداشت', amount: available, Icon: Banknote },
          { label: 'رزرو شده برای برداشت', amount: reserved, Icon: Hourglass },
        ].map(({ label, amount, Icon }) => (
          <div className={styles.panel} key={label}>
            <span>
              <Icon size={17} aria-hidden />
              {label}
            </span>
            <strong>
              {wallet ? number(amount) : <Skeleton width={76} height="0.8em" />} <small>تومان</small>
            </strong>
          </div>
        ))}
      </section>
      {reviews.length > 0 && (
        <section className={s.reviews}>
          <strong>پرداخت‌های نیازمند بررسی</strong>
          <p>این پرداخت‌ها در درگاه تأیید شده‌اند ولی به موجودی سالن اضافه نشده‌اند.</p>
          <ul>
            {reviews.map((review) => (
              <li key={review.refId}>
                <b>{salons.get(review.salonId)?.name}</b>
                <span>{number(review.amount)} تومان</span>
                <span>
                  کد پیگیری <bdi dir="ltr">{persianDigits(review.refId)}</bdi>
                </span>
                <span>{dateTime(review.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className={styles.panel} aria-label="فعالیت کیف پول">
        <div className={s.views} role="group" aria-label="نمای کیف پول">
          {(Object.keys(views) as View[]).map((key) =>
            key === 'balances' && salon ? null : (
              <button
                key={key}
                type="button"
                aria-pressed={view === key}
                onClick={() => {
                  if (view !== key) {
                    setView(key)
                    reset()
                  }
                }}
              >
                {views[key]}
                {key === 'withdrawals' && waiting > 0 && (
                  <span aria-label="نیاز به اقدام">{number(waiting)}</span>
                )}
              </button>
            ),
          )}
        </div>
        {!wallet ? (
          <WalletTableSkeleton headings={headings} filter={!!filters.length} />
        ) : (
          <>
            <Toolbar
              search={search}
              setSearch={(value) => {
                setSearch(value)
                setLimit(25)
              }}
              filter={filter}
              setFilter={(value) => {
                setFilter(value)
                setLimit(25)
              }}
              filters={filters}
              placeholder={placeholder}
              count={count}
            />
            <Table headings={headings} rows={rows} filtered={!!(query || filter)} reset={reset} />
            {count > limit && (
              <div className={styles.more}>
                <button className={styles.secondary} type="button" onClick={() => setLimit(limit + 25)}>
                  نمایش بیشتر
                </button>
              </div>
            )}
          </>
        )}
      </section>
      {selected &&
        ('kind' in selected ? (
          <Dialog title={kinds[selected.kind]} busy={false} onClose={() => setSelected(undefined)}>
            <Details
              rows={[
                ['سالن', current?.name],
                ['مبلغ', number(selected.amount) + ' تومان'],
                ['اثر بر کیف پول', effects[selected.kind]],
                ['زمان ثبت', dateTime(selected.createdAt)],
                ['شرح', selected.description],
                ['کد پیگیری', selected.refId && persianDigits(selected.refId)],
                [
                  'شناسه مرجع',
                  <bdi dir="ltr" key="id">
                    {selected.referenceId}
                  </bdi>,
                ],
              ]}
            />
            {linked && (
              <button type="button" className={styles.secondary} onClick={() => setSelected(linked)}>
                مشاهده درخواست برداشت <ChevronLeft size={16} />
              </button>
            )}
          </Dialog>
        ) : (
          <WithdrawalDialog
            withdrawal={selected}
            salon={current}
            busy={busy || refreshing}
            onClose={() => setSelected(undefined)}
            update={update}
          />
        ))}
    </>
  )
}

import { Input } from '@/components/Inputs'
import { useId, useRef, type ReactNode } from 'react'
import { Check, CircleAlert, Inbox, Search, X } from 'lucide-react'
import { englishDigits, formatNumber } from '@/lib/api'
import { BackButton, type BackAction } from '@/components/BackLink'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Controls'
import styles from './admin.module.css'

const calendar = new Intl.DateTimeFormat('fa-IR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Tehran',
})
export const date = (value?: string | null) => (value ? calendar.format(new Date(value)) : '—')
const time = new Intl.DateTimeFormat('fa-IR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Tehran',
})
export const dateTime = (value: string) => date(value) + '، ساعت ' + time.format(new Date(value))
export const number = formatNumber

export function normalize(value: string) {
  return englishDigits(value.trim().toLowerCase())
    .replace(/ك/g, 'ک')
    .replace(/[يى]/g, 'ی')
    .replace(/[\s\u200c]/g, '')
}

export function Alert({ children, success }: { children: ReactNode; success?: boolean }) {
  const Icon = success ? Check : CircleAlert
  return (
    <div className={success ? styles.success : styles.error} role={success ? 'status' : 'alert'}>
      <Icon size={18} aria-hidden="true" />
      {children}
    </div>
  )
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'green' | 'neutral' | 'amber' | 'red'
}) {
  return (
    <span className={styles.badge} data-tone={tone}>
      {children}
    </span>
  )
}

export function Dialog({
  className = '',
  title,
  back,
  children,
  onClose,
  busy,
}: {
  className?: string
  title: string
  back?: BackAction
  children: ReactNode
  onClose: () => void
  busy: boolean
}) {
  const titleId = useId()
  return (
    <Modal className={styles.dialog + ' ' + className} titleId={titleId} busy={busy} onClose={onClose}>
      <div>
        <div className={styles.dialogTitle}>
          {back && <BackButton {...back} disabled={busy || back.disabled} />}
          <h2 id={titleId}>{title}</h2>
          <button
            className={styles.iconButton}
            type="button"
            aria-label="بستن"
            onClick={onClose}
            disabled={busy}
          >
            <X size={19} />
          </button>
        </div>
        <div className={styles.dialogBody}>{children}</div>
      </div>
    </Modal>
  )
}

export function Details({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className={styles.details}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Empty({ filtered = false, onReset }: { filtered?: boolean; onReset?: () => void }) {
  return (
    <div className={styles.empty}>
      <span>
        <Inbox size={25} />
      </span>
      <strong>{filtered ? 'موردی پیدا نشد' : 'هنوز موردی ثبت نشده است'}</strong>
      {filtered && (
        <button className={styles.link} type="button" onClick={onReset}>
          پاک کردن جست‌وجو و فیلتر
        </button>
      )}
    </div>
  )
}

export function Toolbar({
  search,
  setSearch,
  placeholder,
  filters,
  filter,
  setFilter,
  count,
}: {
  search: string
  setSearch: (value: string) => void
  placeholder: string
  filters: string[]
  filter: string
  setFilter: (value: string) => void
  count: number
}) {
  const searchField = useRef<HTMLInputElement>(null)
  return (
    <div className={styles.toolbar}>
      <div className={styles.search}>
        <Search size={18} />
        <Input
          ref={searchField}
          type="search"
          aria-label={placeholder}
          placeholder={placeholder}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {search && (
          <button
            type="button"
            aria-label="پاک کردن جست‌وجو"
            onClick={() => {
              setSearch('')
              searchField.current?.focus()
            }}
          >
            <X size={16} />
          </button>
        )}
      </div>
      {filters.length > 0 && (
        <div className={styles.filter}>
          <Select
            label="فیلتر فهرست"
            value={filter}
            onChange={setFilter}
            options={[{ value: '', label: 'همه' }, ...filters.map((value) => ({ value, label: value }))]}
          />
        </div>
      )}
      <span className={styles.count} aria-live="polite">
        {number(count)} مورد
      </span>
    </div>
  )
}

export type Row = { key: string; cells: ReactNode[]; action?: ReactNode }

export function Table({
  headings,
  rows,
  filtered,
  reset,
}: {
  headings: string[]
  rows: Row[]
  filtered?: boolean
  reset?: () => void
}) {
  if (!rows.length) return <Empty filtered={filtered} onReset={reset} />
  const hasActions = rows.some((row) => row.action)
  return (
    <div className={styles.scroll} data-scroll-area>
      <table className={styles.table}>
        <thead>
          <tr>
            {headings.map((heading) => (
              <th scope="col" key={heading}>
                {heading}
              </th>
            ))}
            {hasActions && <th scope="col" aria-label="عملیات" />}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, cells, action }) => (
            <tr key={key}>
              {cells.map((cell, index) => (
                <td data-label={headings[index]} key={headings[index]}>
                  {cell}
                </td>
              ))}
              {hasActions && <td className={styles.action}>{action}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

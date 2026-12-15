import { useEffect, useRef, type ReactNode } from 'react'
import { Check, CircleAlert, Inbox, Search, X } from 'lucide-react'
import { englishDigits, formatNumber } from '@/lib/api'
import styles from './admin.module.css'

const calendar = new Intl.DateTimeFormat('fa-IR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Tehran',
})
export const date = (value?: string | null) => (value ? calendar.format(new Date(value)) : '—')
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
  title,
  children,
  onClose,
  busy,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  busy: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current
    node?.showModal()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      node?.close()
      document.body.style.overflow = old
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="detail-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
      onClick={(event) => {
        if (event.target === ref.current && !busy) onClose()
      }}
    >
      <div>
        <div className={styles.dialogTitle}>
          <h2 id="detail-title">{title}</h2>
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
    </dialog>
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
  return (
    <div className={styles.toolbar}>
      <label className={styles.search}>
        <Search size={18} />
        <input
          type="search"
          aria-label={placeholder}
          placeholder={placeholder}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      {filters.length > 0 && (
        <select aria-label="فیلتر فهرست" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="">همه</option>
          {filters.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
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
    <div className={styles.scroll}>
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

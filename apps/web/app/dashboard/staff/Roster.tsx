import { useState } from 'react'
import { ChevronLeft, Search, SlidersHorizontal, X } from 'lucide-react'
import { Select } from '@/components/Controls'
import { Input } from '@/components/Inputs'
import { staffKindLabels, staffRoleLabels, type StaffMember, type StaffRoster } from '@/lib/api'
import { Avatar } from '../account/Avatar'
import { branchText } from '../ContactEditor'
import { Dialog, fa } from '../shared'
import { workingHours } from './Schedule'
import { accessLabel } from './StaffDetails'
import s from '../dashboard.module.css'
import c from './Staff.module.css'

const defaults = { branch: '', status: '', role: '', sort: 'name' }
type Filters = typeof defaults
const byName = new Intl.Collator('fa', { numeric: true })
const kinds = ['all', 'provider', 'employee'] as const

function FilterDialog({
  roster,
  owner,
  filters,
  apply,
  close,
}: {
  roster: StaffRoster
  owner: boolean
  filters: Filters
  apply: (value: Filters) => void
  close: () => void
}) {
  const [values, setValues] = useState(filters)
  function select(key: keyof Filters, label: string, list: Record<string, string>) {
    return (
      <div className={s.field}>
        <span>{label}</span>
        <Select
          label={label}
          value={values[key]}
          options={Object.entries(list).map(([value, label]) => ({ value, label }))}
          onChange={(v) => setValues({ ...values, [key]: v })}
        />
      </div>
    )
  }
  return (
    <Dialog title="فیلتر و مرتب‌سازی" close={close}>
      <div className={s.stack}>
        {roster.branches.length > 1 &&
          select('branch', 'شعبه', {
            '': 'همهٔ شعبه‌ها',
            ...Object.fromEntries(roster.branches.map((b) => [b.id, b.name])),
          })}
        {owner &&
          select('status', 'وضعیت', {
            '': 'همه',
            active: 'فعال',
            inactive: 'غیرفعال',
            pending: 'دعوت شده',
            none: 'بدون دسترسی',
            joined: 'وارد شده',
          })}
        {select('role', 'نقش', { '': 'همهٔ نقش‌ها', ...staffRoleLabels })}
        {select('sort', 'ترتیب نمایش', {
          name: 'نام از الف تا ی',
          reverse: 'نام از ی تا الف',
          branch: 'نام شعبه',
        })}
        <div className={s.actions}>
          <button className={s.primary + ' ' + s.grow} onClick={() => apply(values)}>
            اعمال فیلتر
          </button>
          <button className={s.secondary} onClick={() => apply(defaults)}>
            پاک کردن
          </button>
        </div>
      </div>
    </Dialog>
  )
}

function matches(person: StaffMember, status: string) {
  switch (status) {
    case 'active':
      return person.active
    case 'inactive':
      return !person.active
    case 'pending':
      return person.active && person.invited && !person.joined
    case 'joined':
      return person.active && person.joined
    case 'none':
      return person.active && !person.invited
    default:
      return true
  }
}

export function Roster({
  roster,
  owner,
  today,
  open,
}: {
  roster: StaffRoster
  owner: boolean
  today: string
  open: (member: StaffMember) => void
}) {
  const [term, setTerm] = useState('')
  const [kind, setKind] = useState<(typeof kinds)[number]>('all')
  const [filters, setFilters] = useState(defaults)
  const [filtering, setFiltering] = useState(false)
  const [page, setPage] = useState(1)
  const step = 20
  const filterCount = Object.entries(defaults).filter(([k, v]) => filters[k as keyof Filters] !== v).length
  const needle = branchText(term).replace(/[\s\u200c-]/g, '')
  const entries = roster.members
    .filter(
      (m) =>
        (kind === 'all' || m.kind === kind) &&
        (!filters.role || m.role === filters.role) &&
        matches(m, filters.status) &&
        (!filters.branch || m.branchIds.includes(filters.branch)),
    )
    .map((member) => {
      const assigned = roster.branches.filter((b) => member.branchIds.includes(b.id))
      const names = assigned.map((b) => b.name).join('، ')
      return { member, assigned, names }
    })
    .filter(
      ({ member: m, names }) =>
        !needle ||
        branchText([m.name, m.phone, m.specialty, names].join(' '))
          .replace(/[\s\u200c-]/g, '')
          .includes(needle),
    )
    .sort((a, b) => {
      const name = byName.compare(a.member.name, b.member.name)
      if (filters.sort === 'branch') return byName.compare(a.names, b.names) || name
      return filters.sort === 'reverse' ? -name : name
    })
  function reset() {
    setTerm('')
    setKind('all')
    setFilters(defaults)
    setPage(1)
  }

  return (
    <section className={c.roster} aria-label="فهرست کارکنان">
      <div className={c.controls}>
        <div className={c.tabs}>
          {kinds.map((key) => (
            <button
              type="button"
              aria-pressed={kind === key}
              key={key}
              onClick={() => {
                setKind(key)
                setPage(1)
              }}
            >
              {key === 'all' ? 'همه' : staffKindLabels[key]}{' '}
              <span>
                {fa(
                  key === 'all' ? roster.members.length : roster.members.filter((m) => m.kind === key).length,
                )}
              </span>
            </button>
          ))}
        </div>
        <div className={c.tools}>
          <label className={s.field + ' ' + c.search}>
            <Search size={17} aria-hidden />
            <Input
              type="search"
              value={term}
              onChange={(event) => {
                setTerm(event.currentTarget.value)
                setPage(1)
              }}
              aria-label="جست‌وجوی همکار"
              autoComplete="off"
              placeholder={owner ? 'نام، موبایل یا تخصص' : 'نام یا تخصص'}
            />
          </label>
          <button
            type="button"
            aria-label="فیلتر و مرتب‌سازی"
            aria-haspopup="dialog"
            className={s.secondary + ' ' + c.filter}
            data-active={!!filterCount}
            onClick={() => setFiltering(true)}
          >
            <SlidersHorizontal size={17} />
            {filterCount ? fa(filterCount) : 'فیلتر'}
          </button>
        </div>
      </div>
      {filterCount > 0 && (
        <div className={c.applied}>
          <span>{fa(entries.length)} نتیجه</span>
          <button className={s.textAction} onClick={reset}>
            <X size={14} /> پاک کردن فیلترها
          </button>
        </div>
      )}
      <div className={c.cols} aria-hidden data-owner={owner}>
        <span>همکار</span>
        <span>شعبه</span>
        <span>برنامهٔ امروز</span>
        {owner && <span>ورود به پنل</span>}
      </div>
      {entries.slice(0, page * step).map(({ member: m, assigned, names }) => {
        const active = assigned.filter((b) => b.active && (!filters.branch || b.id === filters.branch))
        const hours = [...new Set(active.map((b) => workingHours(m, b, today)))]
        const text = !m.active || !hours.length ? 'غیرفعال' : hours.length > 1 ? 'برنامهٔ شعبه‌ها' : hours[0]
        return (
          <button
            type="button"
            className={c.person}
            data-owner={owner}
            key={m.id}
            onClick={() => open(m)}
            aria-label={'پروندهٔ ' + m.name}
          >
            <span className={c.identity}>
              <Avatar user={m} size={44} />
              <span>
                <strong>{m.name}</strong>
                <small>
                  {m.specialty || staffKindLabels[m.kind]}
                  {m.role !== 'member' &&
                    m.specialty !== staffRoleLabels[m.role] &&
                    ' · ' + staffRoleLabels[m.role]}
                </small>
              </span>
            </span>
            <span className={c.branch}>{names}</span>
            <span className={c.shift} data-leave={text === 'مرخصی'}>
              <span>امروز</span>
              {text}
            </span>
            {owner && (
              <span
                className={c.status}
                data-state={!m.active ? 'paused' : m.joined ? 'joined' : m.invited ? 'pending' : 'none'}
              >
                {accessLabel(m)}
              </span>
            )}
            <ChevronLeft className={c.arrow} size={18} />
          </button>
        )
      })}
      {!entries.length && (
        <div className={c.noResults}>
          <p>همکاری با این مشخصات پیدا نشد.</p>
          <button className={s.textAction} onClick={reset}>
            نمایش همهٔ همکاران
          </button>
        </div>
      )}
      {entries.length > page * step && (
        <button className={s.textAction + ' ' + s.full} onClick={() => setPage(page + 1)}>
          نمایش بیشتر
        </button>
      )}
      {filtering && (
        <FilterDialog
          roster={roster}
          owner={owner}
          filters={filters}
          apply={(next) => {
            setFilters(next)
            setPage(1)
            setFiltering(false)
          }}
          close={() => setFiltering(false)}
        />
      )}
    </section>
  )
}

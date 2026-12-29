import Link from 'next/link'
import { useEffect, useState } from 'react'
import {
  CalendarDays,
  Check,
  ChevronLeft,
  Clock3,
  Ellipsis,
  MapPin,
  MapPinned,
  PencilLine,
  Phone,
  Plus,
  Power,
  Star,
  Trash2,
  Search,
} from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Input } from '@/components/Inputs'
import {
  branchCapacity,
  branchScheduleOn,
  formatBranchAddress,
  persianDigits,
  plans,
  type Branch,
  type SalonSettings,
} from '@/lib/api'
import { date, Dialog, fa, Notice, planName } from '../shared'
import { tehranDay } from './calendar'
import { branchText } from '../ContactEditor'
import s from '../dashboard.module.css'
import c from './Settings.module.css'

type Operation = 'enable' | 'disable' | 'primary' | 'delete'
export type BranchAction =
  | { type: 'create' }
  | { type: 'limit'; reason: 'create' | 'enable' }
  | { type: 'edit' | 'hours' | 'exceptions' | 'location' | 'options' | Operation; branch: Branch }

function today(branch: Branch, day: string) {
  const { shifts, special } = branchScheduleOn(branch, day)
  if (!shifts) return 'ساعت کاری ثبت نشده'
  const hours = shifts.length
    ? shifts.map(({ start, end }) => persianDigits(start + ' تا ' + end)).join(' و ')
    : 'تعطیل'
  return 'امروز ' + hours + (special ? ' · ' + (special.title || 'برنامهٔ ویژه') : '')
}

type Show = (action: BranchAction) => void

function BranchCard({
  branch,
  show,
  readOnly,
  day,
}: {
  day: string
  branch: Branch
  show: Show
  readOnly: boolean
}) {
  const location = formatBranchAddress(branch)
  return (
    <article className={s.panel + ' ' + c.branch}>
      <div className={c.row}>
        <div className={c.name}>
          <h3>{branch.name}</h3>
          {branch.primary && (
            <span className={c.primary}>
              <Star size={13} />
              اصلی
            </span>
          )}
          <span className={c.state} data-active={branch.active}>
            {branch.active ? 'فعال' : branch.enabled ? 'خارج از ظرفیت' : 'غیرفعال'}
          </span>
        </div>
        {!branch.primary && !readOnly && (
          <button
            className={c.more}
            type="button"
            aria-haspopup="dialog"
            aria-label={'مدیریت ' + branch.name}
            onClick={() => show({ type: 'options', branch })}
          >
            <Ellipsis size={21} />
          </button>
        )}
      </div>
      <div className={c.facts}>
        <div>
          <MapPin />
          <span>
            {location || 'نشانی ثبت نشده'}
            {branch.location && (
              <a
                className={c.mapLink}
                href={
                  'https://www.google.com/maps/dir/?api=1&destination=' +
                  branch.location.lat +
                  ',' +
                  branch.location.lng
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                مسیریابی
              </a>
            )}
          </span>
        </div>
        <div>
          <Phone />
          {branch.phone ? (
            <a href={'tel:' + branch.phone} dir="ltr">
              {persianDigits(branch.phone)}
            </a>
          ) : (
            'شماره تماس ثبت نشده'
          )}
        </div>
        <div>
          <Clock3 />
          {today(branch, day)}
        </div>
      </div>
      {!readOnly && (
        <div className={c.actions}>
          <button type="button" onClick={() => show({ type: 'edit', branch })}>
            <PencilLine size={16} />
            ویرایش شعبه
          </button>
          <button type="button" onClick={() => show({ type: 'hours', branch })}>
            <Clock3 size={16} />
            ساعت کاری
          </button>
          <button type="button" onClick={() => show({ type: 'exceptions', branch })}>
            <CalendarDays size={16} />
            تعطیلی و ساعت ویژه
          </button>
          <button type="button" onClick={() => show({ type: 'location', branch })}>
            <MapPinned size={16} />
            {branch.location ? 'ویرایش موقعیت' : 'ثبت موقعیت'}
          </button>
        </div>
      )}
    </article>
  )
}

export function Branches({ settings, show }: { settings: SalonSettings; show: Show }) {
  const { salon, branches } = settings
  const [day, setDay] = useState(() => tehranDay())
  useEffect(() => {
    const update = () => setDay(tehranDay())
    const timer = window.setInterval(update, 60000)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', update)
    }
  }, [])
  const [query, setQuery] = useState('')
  const limit = branchCapacity(salon)
  const count = branches.length
  const overLimit = branches.some((b) => b.enabled && !b.active)
  const next = salon.scheduled
  const future = plans.find((p) => p.id === next?.plan)?.branches
  const canSearch = branches.length > 5
  const search = branchText(query)
  const filtered =
    canSearch && search
      ? branches.filter((b) =>
          branchText([b.name, b.phone, b.province, b.city, b.address].join(' ')).includes(search),
        )
      : branches
  return (
    <section className={c.branches} aria-label="شعبه‌ها">
      <div className={c.row}>
        <div className={c.capacity}>
          <h2>ظرفیت شعبه‌ها</h2>
          <span>
            {limit === null
              ? fa(count) + ' شعبه'
              : count > limit
                ? fa(count) + ' شعبه · ظرفیت ' + fa(limit)
                : fa(count) + ' از ' + fa(limit) + ' شعبه'}
          </span>
        </div>
        {!salon.suspended && (
          <button
            type="button"
            className={s.primary}
            onClick={() =>
              show(
                limit !== null && count >= limit ? { type: 'limit', reason: 'create' } : { type: 'create' },
              )
            }
          >
            <Plus size={18} />
            افزودن شعبه
          </button>
        )}
      </div>
      {overLimit && !salon.suspended && (
        <Notice>
          اطلاعات شعبه‌های خارج از ظرفیت محفوظ است. با افزایش ظرفیت یا آزاد شدن جای یک شعبه، به ترتیب ثبت
          دوباره فعال می‌شوند. <Link href="/dashboard/subscription">مدیریت اشتراک</Link>
        </Notice>
      )}
      {next && future != null && future < count && (
        <Notice>
          از {date(next.startsAt)} با شروع پلن {planName(next.plan)}، ظرفیت به {fa(future)} شعبه می‌رسد. شعبهٔ
          اصلی در اولویت است و اطلاعات بقیه حفظ می‌شود.
        </Notice>
      )}
      {canSearch && (
        <label className={c.search}>
          <Search size={17} />
          <Input
            aria-label="جستجوی شعبه"
            type="search"
            placeholder="جستجوی نام، نشانی یا تلفن شعبه"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      )}
      <div className={c.branchList}>
        {filtered.map((branch) => (
          <BranchCard day={day} key={branch.id} branch={branch} readOnly={salon.suspended} show={show} />
        ))}
      </div>
      {!filtered.length && <p role="status">شعبه‌ای با این مشخصات پیدا نشد.</p>}
    </section>
  )
}

export function BranchOptions({
  branch,
  full,
  show,
  close,
}: {
  branch: Branch
  full: boolean
  show: Show
  close: () => void
}) {
  return (
    <Dialog title={branch.name} close={close}>
      <div className={c.options}>
        {branch.active && (
          <button className={s.listButton} onClick={() => show({ type: 'primary', branch })}>
            <Star size={18} />
            انتخاب به‌عنوان شعبهٔ اصلی
          </button>
        )}
        <button
          className={s.listButton}
          onClick={() =>
            show(
              !branch.enabled && full
                ? { type: 'limit', reason: 'enable' }
                : { type: branch.enabled ? 'disable' : 'enable', branch },
            )
          }
        >
          <Power size={18} />
          {branch.enabled ? 'غیرفعال کردن شعبه' : 'فعال کردن شعبه'}
        </button>
        <button className={s.listButton} onClick={() => show({ type: 'delete', branch })}>
          <Trash2 size={18} />
          حذف شعبه
        </button>
      </div>
    </Dialog>
  )
}

export function CapacityDialog({
  settings,
  reason,
  close,
}: {
  settings: SalonSettings
  reason: 'create' | 'enable'
  close: () => void
}) {
  const limit = branchCapacity(settings.salon)
  // Enabled branches waiting after a downgrade take the next available slots.
  const enabled = settings.branches.filter((b) => b.enabled).length
  const used = reason === 'create' ? settings.branches.length : enabled
  const upgrade = plans.find((p) => p.branches === null || p.branches > used)
  const toDisable = enabled - (limit ?? enabled) + 1
  return (
    <Dialog title="ظرفیت شعبه‌ها تکمیل است" close={close}>
      <div className={s.stack}>
        {reason === 'create' ? (
          <p>
            شعبهٔ اصلی و شعبه‌های غیرفعال هم در سقف ثبت شعبه حساب می‌شوند. برای افزودن شعبهٔ جدید، پلن{' '}
            {upgrade?.name} را انتخاب کنید.
          </p>
        ) : (
          <p>
            برای فعال کردن یک شعبهٔ دیگر،{' '}
            {limit !== 1 && <>ابتدا {fa(toDisable)} شعبهٔ فرعی را غیرفعال کنید یا </>}
            پلن {upgrade?.name} را انتخاب کنید.
          </p>
        )}
        <Link className={s.primary} href={'/dashboard/subscription?plan=' + upgrade?.id}>
          مشاهده پلن‌ها <ChevronLeft size={17} />
        </Link>
      </div>
    </Dialog>
  )
}

const confirmation = {
  primary: {
    label: 'تغییر شعبهٔ اصلی',
    description: 'تلفن و نشانی این شعبه در صفحهٔ خانه جایگزین اطلاعات شعبهٔ اصلی فعلی می‌شود.',
    icon: Star,
  },
  enable: {
    label: 'فعال کردن شعبه',
    description: 'این شعبه دوباره با همان اطلاعات و ساعت کاری فعال می‌شود.',
    icon: Check,
  },
  disable: {
    label: 'غیرفعال کردن شعبه',
    description:
      'اطلاعات و ساعت کاری شعبه حفظ می‌شود. غیرفعال کردن شعبه، ظرفیت ثبت شعبهٔ جدید را آزاد نمی‌کند.',
    icon: Power,
  },
  delete: {
    label: 'حذف شعبه',
    description: 'تمام اطلاعات این شعبه و ساعت کاری آن برای همیشه حذف می‌شود.',
    icon: Trash2,
  },
}
export function BranchConfirm({
  branch,
  replacement,
  action,
  close,
  busy,
  submit,
}: {
  branch: Branch
  replacement?: Branch
  action: Operation
  close: () => void
  busy: boolean
  submit: () => void
}) {
  const { label, description, icon } = confirmation[action]
  return (
    <ConfirmDialog
      title={label}
      description={
        replacement
          ? description + ' با آزاد شدن ظرفیت، «' + replacement.name + '» خودکار فعال می‌شود.'
          : description
      }
      icon={icon}
      preview={branch.name}
      danger={action === 'delete' || action === 'disable'}
      confirmLabel={label}
      busy={busy}
      onCancel={close}
      onConfirm={submit}
    />
  )
}

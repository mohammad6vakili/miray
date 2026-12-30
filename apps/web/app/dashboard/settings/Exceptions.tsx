import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { CalendarDays, ChevronDown, Clock3, PencilLine, Plus, Trash2 } from 'lucide-react'
import { Accordion } from '@/components/Accordion'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError } from '@/components/Controls'
import { Input } from '@/components/Inputs'
import {
  branchExceptionLimit,
  isBranchExceptions,
  persianDigits,
  type Branch,
  type BranchException,
} from '@/lib/api'
import { fa, Notice } from '../shared'
import { tehranDay, weekday, type DateRange } from './calendar'
import { dateRange, ExceptionCalendar } from './ExceptionCalendar'
import { ShiftFields, issue, time } from './HoursEditor'
import s from '../dashboard.module.css'
import c from './Exceptions.module.css'

type Props = {
  branch: Pick<Branch, 'name' | 'hours' | 'exceptions'>
  staff?: boolean
  busy: boolean
  save: (exceptions: BranchException[]) => void
  close: () => void
}
type Shifts = BranchException['shifts']

function shiftLabel(shifts: Shifts, staff: boolean) {
  if (!shifts.length) return staff ? 'مرخصی' : 'تعطیل'
  return shifts.map(({ start, end }) => persianDigits(start + ' تا ' + end)).join(' و ')
}

function Editor({
  branch,
  staff = false,
  busy,
  save,
  close,
  editing,
}: Props & { editing?: BranchException }) {
  const form = useRef<HTMLFormElement>(null)
  useLayoutEffect(() => {
    // Editing an entry at the bottom of a long list should start at its date.
    form.current?.closest('dialog')?.scrollTo({ top: 0 })
  }, [])
  const titleErrorId = useId()
  const [range, setRange] = useState<DateRange | undefined>(editing)
  const [title, setTitle] = useState(editing?.title ?? '')
  const titleError = title.includes('\0') ? 'عنوان را بررسی کنید.' : ''
  const [specialHours, setSpecialHours] = useState(!!editing?.shifts.length)
  const [custom, setCustom] = useState<Shifts | undefined>(
    editing?.shifts.length ? editing.shifts : undefined,
  )
  const [checked, setChecked] = useState(false)
  const [pending, setPending] = useState<BranchException[]>()
  const other = branch.exceptions.filter((item) => item !== editing)
  const reserved = range && other.find((item) => range.start <= item.end && item.start <= range.end)
  const dateError = reserved
    ? 'برای ' + dateRange(reserved) + ' برنامه ثبت شده است. تاریخ دیگری انتخاب کنید.'
    : checked && !range
      ? 'تاریخ را انتخاب کنید.'
      : ''
  const weekly = range && branch.hours?.[weekday(range.start)]
  const shifts = custom ?? (weekly?.length ? weekly : [{ start: '09:00', end: '18:00' }])
  const normalized = specialHours
    ? shifts.map(({ start, end }) => ({ start: time(start), end: time(end) }))
    : []
  const absenceLabel = staff ? 'ثبت مرخصی' : 'ثبت تعطیلی'
  const submitLabel = editing ? 'ذخیره تغییرات' : specialHours ? 'ثبت ساعت ویژه' : absenceLabel
  const confirmTitle = editing
    ? 'تغییر برنامهٔ ' + (staff ? 'همکار' : 'شعبه')
    : staff
      ? absenceLabel
      : 'ثبت تعطیلی شعبه'

  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setChecked(true)
    const next =
      range &&
      [...other, { start: range.start, end: range.end, title: title.trim(), shifts: normalized }].sort(
        (a, b) => a.start.localeCompare(b.start),
      )
    if (!isBranchExceptions(next)) {
      requestAnimationFrame(() => {
        const field = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
        const target = field?.querySelector<HTMLElement>('button[tabindex="0"]') ?? field
        target?.focus({ preventScroll: true })
        field?.scrollIntoView({ block: 'center' })
      })
      return
    }
    if (editing || !specialHours) setPending(next)
    else save(next)
  }

  return (
    <form className={c.form} ref={form} onSubmit={submit} noValidate>
      <ExceptionCalendar value={range} onChange={setRange} error={dateError} reserved={other} busy={busy} />
      <div role="group" aria-label={staff ? 'نوع برنامه' : 'وضعیت شعبه'} className={c.kind}>
        <button
          type="button"
          disabled={busy}
          aria-pressed={!specialHours}
          onClick={() => setSpecialHours(false)}
        >
          <CalendarDays size={16} /> {staff ? 'مرخصی' : 'تعطیل'}
        </button>
        <button
          type="button"
          disabled={busy}
          aria-pressed={specialHours}
          onClick={() => setSpecialHours(true)}
        >
          <Clock3 size={16} /> ساعت ویژه
        </button>
      </div>
      {specialHours && (
        <div>
          {shifts.map((_, index) => (
            <ShiftFields
              key={index}
              day="ساعت ویژه"
              shifts={shifts}
              index={index}
              busy={busy}
              error={checked ? issue(normalized, index) : undefined}
              change={setCustom}
            />
          ))}
          <p className={c.help}>
            {staff
              ? 'ساعت ویژه در محدودهٔ ساعت کاری هر شعبه جایگزین شیفت‌های هفتگی می‌شود.'
              : 'این ساعت‌ها جایگزین برنامهٔ هفتگی روزهای انتخاب‌شده می‌شوند.'}
          </p>
        </div>
      )}
      <label className={s.field}>
        عنوان (اختیاری)
        <Input
          disabled={busy}
          value={title}
          maxLength={60}
          placeholder={
            specialHours ? 'مثلاً ساعت کاری تابستان' : staff ? 'مثلاً مرخصی سالانه' : 'مثلاً تعطیلات نوروز'
          }
          onChange={(event) => setTitle(event.target.value)}
          name="title"
          aria-invalid={!!titleError}
          aria-describedby={titleError ? titleErrorId : undefined}
        />
        <FieldError id={titleErrorId} message={titleError} />
      </label>
      <div className={s.actions}>
        <button type="submit" disabled={busy} className={s.primary + ' ' + s.grow}>
          {busy ? 'در حال ذخیره…' : submitLabel}
        </button>
        <button type="button" disabled={busy} className={s.secondary} onClick={close}>
          انصراف
        </button>
      </div>
      {pending && range && (
        <ConfirmDialog
          title={confirmTitle}
          icon={specialHours ? Clock3 : CalendarDays}
          description={
            'برنامهٔ «' +
            branch.name +
            '» برای ' +
            dateRange(range) +
            (staff ? ' در همهٔ شعبه‌های محل کار ثبت شود؟' : ' به این صورت ثبت شود؟')
          }
          preview={shiftLabel(normalized, staff)}
          confirmLabel={submitLabel}
          busy={busy}
          onCancel={() => setPending(undefined)}
          onConfirm={() => save(pending)}
        />
      )}
    </form>
  )
}

export function BranchExceptions({ branch, staff = false, busy, save, close }: Props) {
  const [editing, setEditing] = useState<'new' | BranchException | null>(
    branch.exceptions.length ? null : 'new',
  )
  const [removing, setRemoving] = useState<BranchException>()
  if (editing)
    return (
      <Editor
        branch={branch}
        staff={staff}
        busy={busy}
        save={save}
        editing={editing === 'new' ? undefined : editing}
        close={branch.exceptions.length ? () => setEditing(null) : close}
      />
    )

  const today = tehranDay()
  const upcoming = branch.exceptions.filter((item) => item.end >= today)
  const past = branch.exceptions.filter((item) => item.end < today).reverse()

  function row(item: BranchException) {
    const dates = dateRange(item)
    return (
      <div key={item.start} className={c.item}>
        <div className={s.grow}>
          <strong>{dates}</strong>
          {item.title && <p>{item.title}</p>}
          <span data-closed={!item.shifts.length}>{shiftLabel(item.shifts, staff)}</span>
        </div>
        <button type="button" disabled={busy} aria-label={'ویرایش ' + dates} onClick={() => setEditing(item)}>
          <PencilLine size={17} />
        </button>
        <button type="button" disabled={busy} aria-label={'حذف ' + dates} onClick={() => setRemoving(item)}>
          <Trash2 size={17} />
        </button>
      </div>
    )
  }

  return (
    <div className={c.list}>
      {branch.exceptions.length >= branchExceptionLimit ? (
        <Notice>
          تا {fa(branchExceptionLimit)} بازه می‌توانید ثبت کنید. برای افزودن بازهٔ جدید، یکی از بازه‌های قبلی
          را حذف کنید.
        </Notice>
      ) : (
        <button
          type="button"
          disabled={busy}
          className={s.primary + ' ' + s.full}
          onClick={() => setEditing('new')}
        >
          <Plus size={17} /> {staff ? 'افزودن مرخصی یا ساعت ویژه' : 'افزودن تاریخ'}
        </button>
      )}
      {upcoming.length ? (
        <div>{upcoming.map(row)}</div>
      ) : (
        <p>{staff ? 'مرخصی' : 'تعطیلی'} یا ساعت ویژه‌ای برای امروز و روزهای آینده ثبت نشده است.</p>
      )}
      {!!past.length && (
        <Accordion
          triggerClassName={c.pastTrigger}
          title={
            <>
              تاریخ‌های گذشته ({fa(past.length)})
              <ChevronDown size={16} aria-hidden />
            </>
          }
        >
          {past.map(row)}
        </Accordion>
      )}
      {removing && (
        <ConfirmDialog
          title={staff && !removing.shifts.length ? 'حذف مرخصی' : 'حذف برنامهٔ ویژه'}
          icon={Trash2}
          description={'برنامهٔ «' + branch.name + '» برای این تاریخ به ساعت کاری هفتگی برمی‌گردد.'}
          preview={dateRange(removing)}
          confirmLabel={staff && !removing.shifts.length ? 'حذف مرخصی' : 'حذف برنامه'}
          danger
          busy={busy}
          onCancel={() => setRemoving(undefined)}
          onConfirm={() => save(branch.exceptions.filter((item) => item !== removing))}
        />
      )}
    </div>
  )
}

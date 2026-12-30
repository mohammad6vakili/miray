import type { StaffChanges } from './useStaff'
import { PasswordField } from '@/components/PasswordField'
import type { BackAction } from '@/components/BackLink'
import { useId, useRef, useState, type FormEvent } from 'react'
import { BriefcaseBusiness, Camera, Check, Scissors, ShieldCheck, Trash2, UserRound } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { normalizePhone } from '@/lib/numbers'
import { FieldError, Select, validation } from '@/components/Controls'
import { Input } from '@/components/Inputs'
import { usePhotoEditor } from '@/components/PhotoEditor'
import {
  englishDigits,
  fullNameError,
  normalizeFullName,
  passwordError,
  persianDigits,
  staffKindLabels,
  staffRoleLabels,
  type StaffKind,
  type StaffMember,
  type StaffRole,
  type StaffRoster,
} from '@/lib/api'
import { Dialog, useDashboard, useValidation } from '../shared'
import { BranchExceptions } from '../settings/Exceptions'
import { HoursEditor } from '../settings/HoursEditor'
import s from '../dashboard.module.css'
import c from './StaffEditor.module.css'

type Props = {
  mode: 'profile' | 'hours' | 'exceptions'
  member?: StaffMember
  ownProfile?: boolean
  roster: StaffRoster
  busy: boolean
  back?: BackAction
  close: () => void
  save: (body: StaffChanges) => void
}

export function StaffEditor({ mode, member, ownProfile, roster, busy, back, close, save }: Props) {
  if (mode === 'profile')
    return (
      <Profile
        back={back}
        member={member}
        ownProfile={ownProfile}
        roster={roster}
        busy={busy}
        close={close}
        save={save}
      />
    )
  if (!member) return null
  const branches = roster.branches.filter((branch) => branch.active && member.branchIds.includes(branch.id))
  const branchHours = branches.length === 1 ? branches[0].hours : null
  const title = mode === 'hours' ? 'شیفت‌های هفتگی' : 'مرخصی و ساعت ویژه'
  return (
    <Dialog back={back} title={title + ' · ' + member.name} busy={busy} close={close}>
      {mode === 'hours' ? (
        <HoursEditor
          hours={member.hours}
          staff={{ branchHours }}
          close={close}
          busy={busy}
          save={(hours) => save({ hours })}
        />
      ) : (
        <BranchExceptions
          staff
          branch={{ name: member.name, hours: member.hours ?? branchHours, exceptions: member.exceptions }}
          close={close}
          busy={busy}
          save={(exceptions) => save({ exceptions })}
        />
      )}
    </Dialog>
  )
}

const roles = Object.entries(staffRoleLabels).map(([value, label]) => ({ value, label }))
const roleHelp = {
  member: 'فقط برنامهٔ کاری خودش را می‌بیند.',
  reception: 'فهرست تیم و برنامهٔ همکاران شعبه‌های خود را می‌بیند.',
  manager:
    'تیم شعبه‌های خود را می‌بیند و شیفت و مرخصی همکارانی را تنظیم می‌کند که فقط در همین شعبه‌ها کار می‌کنند. مدیران دیگر مستثنا هستند.',
}
const kinds = [
  { value: 'provider', icon: Scissors },
  { value: 'employee', icon: BriefcaseBusiness },
] as const

function Profile({ member, ownProfile, roster, busy, back, close, save }: Omit<Props, 'mode'>) {
  const { user } = useDashboard()
  const ownerProfile = ownProfile || member?.phone === user.phone
  const photoButton = useRef<HTMLButtonElement>(null)
  const branchGroup = useRef<HTMLDivElement>(null)
  const avatarErrorId = useId()
  const branchErrorId = useId()
  const [avatar, setAvatar] = useState(member?.avatar ?? null)
  const photo = usePhotoEditor({ kind: 'staff', disabled: busy, onApply: setAvatar })
  const [removing, setRemoving] = useState(false)
  const [pending, setPending] = useState<StaffChanges>()
  const assigned = member?.branchIds ?? []
  const branches = roster.branches.filter((branch) => branch.active || assigned.includes(branch.id))
  const [selection, setSelected] = useState<string[]>(() =>
    member ? assigned : branches.slice(0, 1).map((branch) => branch.id),
  )
  const selectedBranches = branches.filter(({ id }) => selection.includes(id))
  const selected = selectedBranches.map(({ id }) => id)
  const [checked, setChecked] = useState(false)
  const branchError = checked && !selected.length ? 'حداقل یک شعبه را انتخاب کنید.' : ''
  const providers = roster.members.filter((person) => person.enabled && person.kind === 'provider')
  const full = roster.providerLimit != null && providers.length >= roster.providerLimit
  const needsSlot = !member || (member.enabled && member.kind !== 'provider')
  const providerBlocked = full && needsSlot
  const [kind, setKind] = useState<StaffKind>(member?.kind ?? (providerBlocked ? 'employee' : 'provider'))
  const [role, setRole] = useState<StaffRole>(member?.role ?? 'member')
  const [phone, setPhone] = useState(member?.phone ?? (ownerProfile ? user.phone : ''))
  const phoneChanged = !!member && !member.invited && normalizePhone(phone) !== member.phone
  const passwordRequired = !ownerProfile && (!member || !!member.needsInitialPassword || phoneChanged)
  const fields = useValidation({
    password: (value) => (!member?.invited && (passwordRequired || value) ? passwordError(value) : ''),
    name: fullNameError,
    phone: (value) => {
      if (ownerProfile || member?.invited) return ''
      const phone = normalizePhone(value)
      return (
        validation.phone(value) ||
        (phone === user.phone
          ? 'این شماره متعلق به مالک سالن است.'
          : roster.members.some((item) => item.id !== member?.id && item.phone === phone)
            ? 'این شماره قبلاً برای یکی از همکاران ثبت شده است.'
            : '')
      )
    },
  })

  function toggle(id: string) {
    setSelected(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setChecked(true)
    if (!fields.validate(event.currentTarget)) return
    if (photo.error) {
      photoButton.current?.focus()
      return
    }
    if (!selected.length) {
      branchGroup.current?.querySelector('button')?.focus()
      return
    }
    const form = new FormData(event.currentTarget)
    const name = normalizeFullName(String(form.get('name')))
    const specialty = String(form.get('specialty')).trim()
    const changed: StaffChanges = ownProfile ? { ownProfile: true } : {}
    const password = form.get('password')
    if (typeof password === 'string' && password) changed.password = password
    const nextPhone = normalizePhone(String(form.get('phone')))
    if (member?.phone !== nextPhone) changed.phone = nextPhone
    if (!member || englishDigits(name) !== englishDigits(member.name)) changed.name = name
    if (!member || englishDigits(specialty) !== englishDigits(member.specialty)) changed.specialty = specialty
    if (kind !== member?.kind) changed.kind = kind
    if (role !== member?.role) changed.role = role
    if (selected.length !== assigned.length || selected.some((id) => !assigned.includes(id)))
      changed.branchIds = selected
    // A stored portrait is WebP. The server accepts only a fresh JPEG or an explicit removal.
    if (avatar !== (member?.avatar ?? null)) changed.avatar = avatar
    if (!Object.keys(changed).length) return close()
    if (member && (changed.phone || (member.invited && (changed.role || changed.branchIds || changed.kind))))
      return setPending(changed)
    save(changed)
  }

  return (
    <Dialog
      back={back}
      title={ownProfile ? 'ثبت پروفایل خدمت‌دهندهٔ مالک' : member ? 'ویرایش مشخصات همکار' : 'افزودن همکار'}
      busy={busy}
      close={close}
    >
      <form className={c.form} onSubmit={submit} noValidate>
        <div>
          <div className={c.upload}>
            <span className={c.avatar}>
              {avatar ? (
                <img alt="عکس همکار" src={avatar} width={60} height={60} />
              ) : (
                <UserRound size={26} strokeWidth={1.6} />
              )}
            </span>
            <div className={s.grow}>
              {photo.picker}
              <div className={s.actions}>
                <button
                  type="button"
                  ref={photoButton}
                  className={s.secondary}
                  disabled={busy}
                  aria-invalid={!!photo.error}
                  aria-describedby={photo.error ? avatarErrorId : undefined}
                  onClick={photo.choose}
                >
                  <Camera size={16} />
                  {avatar ? 'تغییر عکس' : 'افزودن عکس'}
                </button>
                {avatar && (
                  <button
                    type="button"
                    className={s.danger}
                    aria-label="حذف عکس"
                    disabled={busy}
                    onClick={() => setRemoving(true)}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
              <span className={s.subtle}>JPG، PNG یا WebP تا ۸ مگابایت</span>
            </div>
          </div>
          {photo.error && (
            <div className={s.between}>
              <FieldError message={photo.error} id={avatarErrorId} />
              <button type="button" className={s.textAction} onClick={photo.clearError}>
                لغو انتخاب
              </button>
            </div>
          )}
        </div>
        <div className={c.identity}>
          <label className={s.field}>
            نام و نام خانوادگی
            <Input
              required
              {...fields.input('name')}
              disabled={busy}
              autoComplete="off"
              maxLength={100}
              defaultValue={member?.name ?? (ownProfile ? user.name : '')}
              placeholder="مثلاً نازنین کریمی"
            />
            {fields.message('name')}
          </label>
          <label className={s.field}>
            شماره موبایل
            <Input
              required
              {...fields.input('phone')}
              type="tel"
              dir="ltr"
              readOnly={!!ownerProfile || !!member?.invited}
              disabled={busy}
              autoComplete="off"
              maxLength={30}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="۰۹۱۲ ۰۰۰ ۰۰۰۰"
            />
            {fields.message('phone')}
            {member?.invited && (
              <span className={s.subtle}>برای اصلاح شماره، ابتدا دسترسی ورود را لغو کنید.</span>
            )}
          </label>
        </div>
        <div className={s.field}>
          نوع همکاری
          <div className={c.kinds} role="group" aria-label="نوع همکاری">
            {kinds.map(({ value, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={kind === value}
                disabled={
                  busy ||
                  (!!ownerProfile && value === 'employee') ||
                  (providerBlocked && value === 'provider')
                }
                onClick={() => setKind(value)}
              >
                <Icon size={16} />
                {staffKindLabels[value]}
              </button>
            ))}
          </div>
          {providerBlocked && <p className={s.subtle}>ظرفیت خدمت‌دهندگان پلن تکمیل است.</p>}
        </div>
        {!ownerProfile && !member?.invited && (
          <PasswordField
            {...fields.input('password')}
            label="رمز عبور اولیهٔ همکار"
            required={passwordRequired}
            autoComplete="new-password"
            disabled={busy}
            hint={
              passwordRequired
                ? 'دست‌کم ۱۲ نویسه. اگر همکار حساب دارد، با رمز همان حساب وارد می‌شود.'
                : 'در صورت نیاز، رمز اولیهٔ تازه تعیین کنید.'
            }
            message={fields.message('password')}
          />
        )}
        <label className={s.field}>
          تخصص یا عنوان شغلی (اختیاری)
          <Input
            name="specialty"
            maxLength={100}
            disabled={busy}
            defaultValue={member?.specialty}
            placeholder={kind === 'provider' ? 'مثلاً رنگ مو و کوتاهی' : 'مثلاً مسئول پذیرش'}
          />
        </label>
        <div className={s.field}>
          شعبهٔ محل کار
          {branches.length === 1 && selected.length ? (
            <span className={c.single}>
              <Check size={16} />
              {branches[0].name}
            </span>
          ) : (
            <div
              ref={branchGroup}
              className={c.branches}
              role="group"
              aria-label="شعبه‌های محل کار"
              aria-invalid={!!branchError}
              aria-describedby={branchError ? branchErrorId : undefined}
            >
              {branches.map(({ id, name, active }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected.includes(id)}
                  disabled={busy}
                  onClick={() => toggle(id)}
                >
                  <span>{selected.includes(id) && <Check size={13} strokeWidth={3} />}</span>
                  {name}
                  {!active && ' (غیرفعال)'}
                </button>
              ))}
            </div>
          )}
          <FieldError id={branchErrorId} message={branchError} />
          {!!selected.length && !selectedBranches.some((branch) => branch.active) && (
            <p className={s.subtle}>برای دسترسی به پنل، یک شعبهٔ فعال هم انتخاب کنید.</p>
          )}
        </div>
        <div className={s.field}>
          سطح دسترسی
          <Select
            label="سطح دسترسی"
            value={role}
            options={roles}
            disabled={busy}
            onChange={(value) => setRole(value as StaffRole)}
          />
          <p aria-live="polite" className={s.subtle}>
            {!member ? 'پس از ثبت و دعوت، ' : !member.invited && 'پس از دعوت، '}
            {roleHelp[role]}
          </p>
        </div>
        <div className={c.footer}>
          <button className={s.primary + ' ' + s.full} disabled={busy}>
            {busy ? 'در حال ذخیره…' : member ? 'ذخیره تغییرات' : 'ثبت همکار'}
          </button>
        </div>
      </form>
      {removing && (
        <ConfirmDialog
          danger
          title="عکس همکار حذف شود؟"
          description="عکس پس از ذخیرهٔ مشخصات حذف می‌شود."
          confirmLabel="حذف عکس"
          icon={Trash2}
          onCancel={() => setRemoving(false)}
          onConfirm={() => {
            setRemoving(false)
            setAvatar(null)
            photo.clearError()
          }}
        />
      )}
      {pending && member && (
        <ConfirmDialog
          title={pending.phone ? 'شماره موبایل عوض شود؟' : 'تغییر دسترسی همکار'}
          icon={ShieldCheck}
          description={
            pending.phone
              ? 'شمارهٔ جدید برای «' +
                member.name +
                '» ثبت می‌شود. برای ورود به پنل باید او را جداگانه دعوت کنید.'
              : 'دسترسی «' + member.name + '» برای شعبه‌های انتخابی تغییر می‌کند.'
          }
          preview={
            pending.phone
              ? persianDigits(pending.phone)
              : [
                  staffKindLabels[kind],
                  staffRoleLabels[role],
                  selectedBranches.map((branch) => branch.name).join('، '),
                ].join(' · ')
          }
          confirmLabel={pending.phone ? 'تأیید تغییر شماره' : 'تأیید تغییر دسترسی'}
          busy={busy}
          onCancel={() => setPending(undefined)}
          onConfirm={() => save(pending)}
        />
      )}
    </Dialog>
  )
}

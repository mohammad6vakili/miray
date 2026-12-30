'use client'

import { useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import { LockKeyhole, Moon, Settings2, ShieldCheck, Sun, UserRound } from 'lucide-react'
import { Input, Textarea } from '@/components/Inputs'
import { applyTheme } from '@/components/ProfileTheme'
import {
  api,
  bioError,
  formatNumber,
  fullNameError,
  maxBioLength,
  normalizeBio,
  normalizeFullName,
  type Session,
  type Theme,
  type User,
} from '@/lib/api'
import { handleFailure, useValidation, Notice, PageTitle } from '../shared'
import { AvatarEditor } from './AvatarEditor'
import { ChangePassword } from './ChangePassword'
import { BirthDate } from './BirthDate'
import a from './Account.module.css'
import s from '../dashboard.module.css'

const tabs = [
  { id: 'profile', title: 'اطلاعات شخصی', Icon: UserRound },
  { id: 'security', title: 'امنیت حساب', Icon: ShieldCheck },
  { id: 'settings', title: 'تنظیمات', Icon: Settings2 },
] as const
const themes = [
  { id: 'light', title: 'روشن', Icon: Sun },
  { id: 'dark', title: 'تیره', Icon: Moon },
] as const
type Tab = (typeof tabs)[number]['id']
type Props = {
  user: User
  customer?: boolean
  refresh: () => Promise<void>
  saveProfile: (user: Pick<User, 'name' | 'birthDate' | 'bio'>) => void
  embedded?: boolean
}

function Appearance({ theme, refresh }: { theme: Theme; refresh: Props['refresh'] }) {
  const [pending, setPending] = useState<Theme>()
  const [selected, setSelected] = useState<Theme>()
  const active = selected ?? theme

  async function change(next: Theme) {
    if (pending || active === next) return
    setPending(next)
    try {
      await api('/me/theme', 'PATCH', { theme: next })
      await applyTheme(next, true)
      setSelected(next)
      await refresh()
      setSelected(undefined)
    } catch (error) {
      handleFailure(error)
    } finally {
      setPending(undefined)
    }
  }

  return (
    <section className={s.panel + ' ' + s.stack}>
      <div>
        <h2>ظاهر پلتفرم</h2>
        <p>انتخاب شما برای این حساب روی دستگاه‌های دیگر هم اعمال می‌شود.</p>
      </div>
      <div className={a.themeChoices} role="group" aria-label="تم پلتفرم">
        {themes.map(({ id, title, Icon }) => (
          <button
            key={id}
            type="button"
            className={a.themeOption}
            aria-pressed={active === id}
            disabled={!!pending}
            onClick={() => void change(id)}
          >
            <span className={a.sample} data-preview={id} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>
              <Icon size={17} aria-hidden="true" />
              {title}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

export function AccountProfile({ user, customer = false, refresh, saveProfile, embedded = false }: Props) {
  const [tab, setTab] = useState<Tab>('profile')
  const [draft, setDraft] = useState<string>()
  const [birthdayDraft, setBirthdayDraft] = useState<string | null>()
  const [bioDraft, setBioDraft] = useState<string>()
  const name = draft ?? user.name
  const birthDate = birthdayDraft === undefined ? (user.birthDate ?? null) : birthdayDraft
  const bio = bioDraft ?? user.bio ?? ''
  const changedBio = normalizeBio(bio) !== (user.bio ?? '')
  const changedBirthday = birthDate !== (user.birthDate ?? null)
  const changed = normalizeFullName(name) !== user.name || changedBirthday || changedBio
  const fields = useValidation({ name: fullNameError, bio: bioError })
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const id = useId()
  const bioField = fields.input('bio')
  const available = customer ? tabs.filter((item) => item.id !== 'security') : tabs

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? available.length - 1
          : event.key === 'ArrowLeft'
            ? (index + 1) % available.length
            : event.key === 'ArrowRight'
              ? (index + available.length - 1) % available.length
              : null
    if (next === null) return
    event.preventDefault()
    setTab(available[next].id)
    document.getElementById(id + available[next].id)?.focus()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !fields.validate(event.currentTarget)) return
    const next = normalizeFullName(name)
    setBusy(true)
    try {
      const { user: savedUser } = await api<Session>('/me', 'PATCH', {
        name: next,
        ...(changedBirthday && { birthDate }),
        ...(changedBio && { bio: normalizeBio(bio) || null }),
      })
      saveProfile({ name: savedUser.name, birthDate: savedUser.birthDate, bio: savedUser.bio })
      setSaved(true)
      setDraft(undefined)
      setBirthdayDraft(undefined)
      setBioDraft(undefined)
    } catch (err) {
      handleFailure(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={a.profile}>
      {!embedded && <PageTitle title="حساب کاربری" />}
      <div className={a.tabs} role="tablist" aria-label="بخش‌های حساب کاربری">
        {available.map(({ id: key, title, Icon }, index) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={id + key}
            aria-selected={tab === key}
            aria-controls={id + 'panel'}
            tabIndex={tab === key ? 0 : -1}
            onClick={() => setTab(key)}
            onKeyDown={(event) => navigate(event, index)}
          >
            <Icon size={17} aria-hidden="true" /> {title}
          </button>
        ))}
      </div>
      <div className={a.tabPanel} role="tabpanel" id={id + 'panel'} aria-labelledby={id + tab} tabIndex={0}>
        {tab === 'profile' && (
          <section className={s.panel}>
            <AvatarEditor user={user} refresh={refresh} disabled={busy} />
            <form noValidate onSubmit={submit} className={s.stack}>
              <label className={s.field}>
                نام و نام خانوادگی
                <Input
                  {...fields.input('name')}
                  autoComplete="name"
                  required
                  maxLength={100}
                  disabled={busy}
                  value={name}
                  onChange={(event) => {
                    setDraft(event.target.value)
                    setSaved(false)
                  }}
                />
                {fields.message('name')}
              </label>
              <label className={s.field}>
                شماره موبایل
                <span className={a.mobile}>
                  <Input type="tel" dir="ltr" value={user.phone} readOnly />
                  <LockKeyhole size={16} aria-hidden />
                </span>
              </label>
              <BirthDate
                disabled={busy}
                value={birthDate}
                onChange={(value) => {
                  setBirthdayDraft(value)
                  setSaved(false)
                }}
              />
              <div className={s.field}>
                <label htmlFor={id + 'bio'} className={a.bioLabel}>
                  بیوگرافی <small>اختیاری</small>
                </label>
                <Textarea
                  {...bioField}
                  id={id + 'bio'}
                  aria-describedby={[bioField['aria-describedby'], id + 'bio-count']
                    .filter(Boolean)
                    .join(' ')}
                  rows={3}
                  maxLength={maxBioLength}
                  disabled={busy}
                  dir="auto"
                  placeholder="چند خط دربارهٔ خودتان بنویسید"
                  value={bio}
                  onChange={(event) => {
                    setBioDraft(event.target.value)
                    setSaved(false)
                  }}
                />
                {fields.message('bio')}
                <span id={id + 'bio-count'} className={a.bioCount}>
                  {formatNumber(bio.length)} از {formatNumber(maxBioLength)} نویسه
                </span>
              </div>
              {saved && !changed && <Notice kind="success">اطلاعات شما ذخیره شد.</Notice>}
              <div className={s.actions}>
                <button className={s.primary} type="submit" disabled={busy || !changed}>
                  {busy ? 'در حال ذخیره…' : 'ذخیره تغییرات'}
                </button>
              </div>
            </form>
          </section>
        )}
        {tab === 'security' && <ChangePassword />}
        {tab === 'settings' && <Appearance theme={user.theme ?? 'light'} refresh={refresh} />}
      </div>
    </div>
  )
}

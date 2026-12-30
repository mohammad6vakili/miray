'use client'

import Link from 'next/link'
import { useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import { LockKeyhole, LogOut, Moon, Settings2, ShieldCheck, Sun, UserRound, Wallet } from 'lucide-react'
import { Input } from '@/components/Inputs'
import { LogoutButton } from '@/components/LogoutButton'
import { applyTheme } from '@/components/ProfileTheme'
import { api, fullNameError, normalizeFullName, type Theme, type User } from '@/lib/api'
import { accountHref } from '@/lib/salon-routes'
import { handleFailure, useValidation, Notice, PageTitle } from '../shared'
import { AvatarEditor } from './AvatarEditor'
import { ChangePassword } from './ChangePassword'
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
  saveName: (name: string) => void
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

export function AccountProfile({ user, customer = false, refresh, saveName, embedded = false }: Props) {
  const [tab, setTab] = useState<Tab>('profile')
  const [draft, setDraft] = useState<string>()
  const name = draft ?? user.name
  const fields = useValidation({ name: fullNameError })
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<string>()
  const id = useId()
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
      await api('/me', 'PATCH', { name: next })
      saveName(next)
      setSaved(next)
      setDraft(undefined)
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
                    setSaved(undefined)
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
              {saved && saved === user.name && <Notice kind="success">اطلاعات شما ذخیره شد.</Notice>}
              <div className={s.actions}>
                <button
                  className={s.primary}
                  type="submit"
                  disabled={busy || normalizeFullName(name) === user.name}
                >
                  {busy ? 'در حال ذخیره…' : 'ذخیره تغییرات'}
                </button>
              </div>
            </form>
          </section>
        )}
        {tab === 'security' && <ChangePassword />}
        {tab === 'settings' && <Appearance theme={user.theme ?? 'light'} refresh={refresh} />}
      </div>
      <div className={a.footer}>
        {!user.isAdmin && (
          <Link className={s.secondary} href="/login?reauth=1">
            تغییر نقش ورود
          </Link>
        )}
        {customer && (
          <Link className={s.secondary} href={accountHref('customer', true)}>
            <Wallet size={17} aria-hidden="true" /> کیف پول شخصی
          </Link>
        )}
        <LogoutButton className={s.danger} redirectTo="/login" disabled={busy}>
          <LogOut size={18} aria-hidden="true" /> خروج از حساب
        </LogoutButton>
      </div>
    </div>
  )
}

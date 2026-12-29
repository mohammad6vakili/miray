'use client'

import { Input } from '@/components/Inputs'
import Link from 'next/link'
import { LogoutButton } from '@/components/LogoutButton'
import { useState, type FormEvent } from 'react'
import { LockKeyhole, LogOut, Shield } from 'lucide-react'
import { api, ownedSalon } from '@/lib/api'
import { validation } from '@/components/Controls'
import { handleFailure, useValidation, Notice, PageTitle, useDashboard } from '../shared'
import { AvatarEditor } from './AvatarEditor'
import a from './Account.module.css'
import s from '../dashboard.module.css'

export default function Account() {
  const dashboard = useDashboard()
  const { user, saveName, tenantId, canCreate } = dashboard
  const owned = ownedSalon(dashboard)
  // Follow profile updates from another tab until the user starts editing.
  const [draft, setDraft] = useState<string>()
  const name = draft ?? user.name ?? ''
  const fields = useValidation({ name: (value) => validation.required(value, 'نام و نام خانوادگی', 2) })
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<string>()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !fields.validate(event.currentTarget)) return
    const next = name.trim()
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
    <div className={s.narrow}>
      <PageTitle
        title="حساب کاربری"
        description={
          user.isAdmin ? 'حساب مدیر میرای' : 'نام و عکس شما در پنل با این اطلاعات نمایش داده می‌شود.'
        }
      />
      <section className={s.panel}>
        <AvatarEditor disabled={busy} />
        <form noValidate onSubmit={submit} className={s.stack}>
          <label className={s.field}>
            نام و نام خانوادگی
            <Input
              {...fields.input('name')}
              placeholder="نام و نام خانوادگی‌تان را بنویسید"
              autoComplete="name"
              required
              minLength={2}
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
            <span className={s.subtle}>
              {owned
                ? '«' +
                  owned.name +
                  '» با این شماره ثبت شده است. برای ثبت سالن مستقل، با شمارهٔ دیگری حساب بسازید.'
                : 'با این شماره وارد میرای می‌شوید.'}
            </span>
          </label>
          {saved && saved === user.name && <Notice kind="success">اطلاعات شما ذخیره شد.</Notice>}
          <div className={s.actions + ' ' + a.save}>
            <button className={s.primary} type="submit" disabled={busy}>
              {busy ? 'در حال ذخیره…' : 'ذخیره تغییرات'}
            </button>
            {canCreate && (
              <Link className={s.secondary} href="/dashboard/new">
                ساخت سالن
              </Link>
            )}
          </div>
        </form>
      </section>
      <div className={s.accountActions}>
        <LogoutButton className={s.danger} redirectTo={tenantId ? '/login' : '/'} disabled={busy}>
          <LogOut size={18} />
          خروج از حساب
        </LogoutButton>
        {user.isAdmin && (
          <Link className={s.secondary} href="/admin">
            <Shield size={18} /> مدیریت میرای
          </Link>
        )}
      </div>
    </div>
  )
}

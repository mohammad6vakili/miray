'use client'

import { useState, type FormEvent } from 'react'
import { KeyRound } from 'lucide-react'
import { FieldError } from '@/components/Controls'
import { PasswordField } from '@/components/PasswordField'
import { api, ApiError, passwordError } from '@/lib/api'
import { Dialog, handleFailure, Notice, useValidation } from '../shared'
import s from '../dashboard.module.css'

export function ChangePassword() {
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  return (
    <section className={s.panel + ' ' + s.stack}>
      <div className={s.between}>
        <h2 className={s.row}>
          <KeyRound size={18} aria-hidden /> رمز عبور
        </h2>
        <button
          type="button"
          className={s.secondary}
          onClick={() => {
            setSaved(false)
            setOpen(true)
          }}
        >
          تغییر رمز عبور
        </button>
      </div>
      {saved && <Notice kind="success">رمز عبور تغییر کرد.</Notice>}
      {open && (
        <PasswordDialog
          close={() => setOpen(false)}
          done={() => {
            setOpen(false)
            setSaved(true)
          }}
        />
      )}
    </section>
  )
}

function PasswordDialog({ close, done }: { close: () => void; done: () => void }) {
  const [busy, setBusy] = useState(false)
  const [currentIssue, setCurrentIssue] = useState('')
  const [password, setPassword] = useState('')
  const fields = useValidation({
    currentPassword: (value) => (value ? '' : 'رمز عبور فعلی را وارد کنید.'),
    password: passwordError,
    confirmation: (value) =>
      value === password && value ? '' : 'تکرار رمز عبور باید با رمز جدید یکسان باشد.',
  })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    if (busy || !fields.validate(form)) return
    const data = new FormData(form)
    setCurrentIssue('')
    setBusy(true)
    try {
      await api('/me/password', 'PATCH', { currentPassword: data.get('currentPassword'), password })
      done()
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) setCurrentIssue(err.message)
      else handleFailure(err)
    } finally {
      setBusy(false)
    }
  }

  const current = fields.input('currentPassword')
  return (
    <Dialog title="تغییر رمز عبور" close={close} busy={busy}>
      <form className={s.stack} noValidate onSubmit={submit}>
        <PasswordField
          {...current}
          label="رمز عبور فعلی"
          autoComplete="current-password"
          disabled={busy}
          required
          aria-invalid={!!currentIssue || current['aria-invalid']}
          aria-describedby={currentIssue ? 'wrong-current-password' : current['aria-describedby']}
          onChange={() => setCurrentIssue('')}
          message={
            currentIssue ? (
              <FieldError id="wrong-current-password" message={currentIssue} />
            ) : (
              fields.message('currentPassword')
            )
          }
        />
        <PasswordField
          {...fields.input('password')}
          label="رمز عبور جدید"
          autoComplete="new-password"
          disabled={busy}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          hint="دست‌کم ۱۲ نویسه"
          message={fields.message('password')}
        />
        <PasswordField
          {...fields.input('confirmation')}
          label="تکرار رمز عبور جدید"
          autoComplete="new-password"
          disabled={busy}
          required
          message={fields.message('confirmation')}
        />
        <div className={s.actions}>
          <button type="button" className={s.secondary} disabled={busy} onClick={close}>
            انصراف
          </button>
          <button type="submit" className={s.primary + ' ' + s.grow} disabled={busy}>
            ذخیره رمز عبور
          </button>
        </div>
      </form>
    </Dialog>
  )
}

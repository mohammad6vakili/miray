'use client'

import { useState, type ComponentPropsWithoutRef } from 'react'
import { LogOut } from 'lucide-react'
import { api } from '@/lib/api'
import { ConfirmDialog } from './ConfirmDialog'

type Props = Omit<ComponentPropsWithoutRef<'button'>, 'type' | 'onClick'> & {
  redirectTo: '/' | '/login' | '/login?as=customer' | '/register'
  changePhone?: boolean
  customer?: boolean
}

export function LogoutButton({ redirectTo, changePhone, customer, disabled, ...props }: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function logout() {
    if (busy) return
    setBusy(true)
    try {
      await api('/auth/logout', 'POST', changePhone ? { intent: 'setup' } : undefined)
      window.location.replace(redirectTo + (changePhone ? window.location.search : ''))
    } catch {
      // The API toast is displayed inside the dialog. Allow another attempt.
      setBusy(false)
    }
  }

  return (
    <>
      <button
        {...props}
        type="button"
        aria-haspopup="dialog"
        disabled={disabled || busy}
        onClick={() => setOpen(true)}
      />
      {open && (
        <ConfirmDialog
          title={changePhone ? 'تغییر شماره موبایل' : 'خروج از حساب'}
          description={
            changePhone
              ? 'اطلاعات این فرم ذخیره نمی‌شود. برای ادامه، شمارهٔ جدید را با کد تأیید کنید.'
              : customer
                ? 'برای ورود دوباره به حساب مشتری، شماره موبایل و کد پیامک را وارد کنید.'
                : 'برای ورود دوباره، شماره موبایل و رمز عبور خود را وارد کنید.'
          }
          icon={LogOut}
          confirmLabel={changePhone ? 'تغییر شماره' : 'خروج از حساب'}
          busy={busy}
          onCancel={() => setOpen(false)}
          onConfirm={logout}
        />
      )}
    </>
  )
}

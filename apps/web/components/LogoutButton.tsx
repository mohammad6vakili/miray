'use client'

import { useState, type ComponentPropsWithoutRef } from 'react'
import { LogOut } from 'lucide-react'
import { api } from '@/lib/api'
import { ConfirmDialog } from './ConfirmDialog'

type Props = Omit<ComponentPropsWithoutRef<'button'>, 'type' | 'onClick'> & { redirectTo: '/' | '/login' }

export function LogoutButton({ redirectTo, disabled, ...props }: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function logout() {
    if (busy) return
    setBusy(true)
    try {
      await api('/auth/logout', 'POST')
      window.location.replace(redirectTo)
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
          title="خروج از حساب"
          description="از حساب میرآی در این مرورگر خارج می‌شوید. برای ورود دوباره به کد تأیید نیاز دارید."
          icon={LogOut}
          confirmLabel="خروج از حساب"
          busy={busy}
          onCancel={() => setOpen(false)}
          onConfirm={logout}
        />
      )}
    </>
  )
}

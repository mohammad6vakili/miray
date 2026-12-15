'use client'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ChevronRight, PencilLine } from 'lucide-react'
import { api, englishDigits, plans, type Session } from '@/lib/api'
import { Brand } from './Brand'
import Link from 'next/link'
import s from './SignIn.module.css'

function destination(session: Session, register: boolean) {
  const query = new URLSearchParams(location.search)
  const plan = plans.find((p) => p.id === query.get('plan'))
  const next = query.get('next')
  if (plan) return (session.salons.length ? '/dashboard/subscription' : '/dashboard/new') + '?plan=' + plan.id
  if (next && /^\/(admin|dashboard)([/?]|$)/.test(next)) return next
  if (register && !session.tenantId) return '/dashboard/new'
  if (session.user.isAdmin) return '/admin'
  return session.salons.length ? '/dashboard' : '/dashboard/new'
}
export function SignIn({ register = false }: { register?: boolean }) {
  const codeInput = useRef<HTMLInputElement>(null)
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [verify, setVerify] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    api<Session>('/me')
      .then((session) => {
        if (active) location.replace(destination(session, register))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [register])
  async function send(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      if (verify) {
        const session = await api<Session>('/auth/verify', 'POST', { phone, code })
        location.replace(destination(session, register))
        return
      }
      await api('/auth/request', 'POST', { phone })
      setVerify(true)
    } catch (e) {
      setError((e as Error).message)
      setCode('')
      codeInput.current?.focus()
    }
    setBusy(false)
  }
  return (
    <main className={s.wrap}>
      <div className={s.card}>
        <Link href="/" aria-label="میرای">
          <Brand />
        </Link>
        <h1>{verify ? 'کد تأیید را وارد کنید' : register ? 'ساخت حساب میرای' : 'ورود به میرای'}</h1>
        <p>
          {verify ? (
            <>
              برای شمارهٔ <bdi dir="ltr">{phone}</bdi>{' '}
              <button
                className={s.edit}
                type="button"
                onClick={() => {
                  setVerify(false)
                  setError('')
                  setCode('')
                }}
              >
                <PencilLine size={15} />
                ویرایش
              </button>
            </>
          ) : register ? (
            'با شمارهٔ موبایل خودتان شروع کنید.'
          ) : (
            'اگر حساب ندارید با همین شماره ثبت‌نام می‌کنید.'
          )}
        </p>
        <form onSubmit={send}>
          {verify ? (
            <label>
              کد چهاررقمی
              <input
                ref={codeInput}
                key="code"
                className={s.code}
                required
                minLength={4}
                maxLength={4}
                dir="ltr"
                inputMode="numeric"
                autoFocus
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => {
                  setError('')
                  setCode(englishDigits(e.target.value).replace(/\D/g, ''))
                }}
              />
            </label>
          ) : (
            <label>
              شماره موبایل
              <input
                key="phone"
                type="tel"
                dir="ltr"
                placeholder="0912 345 6789"
                autoFocus
                autoComplete="tel"
                required
                maxLength={22}
                value={phone}
                onChange={(e) => setPhone(englishDigits(e.target.value))}
              />
            </label>
          )}
          {verify && process.env.NODE_ENV === 'development' && (
            <p className={s.hint}>
              کد آزمایشی <bdi dir="ltr">1234</bdi>
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <button type="submit" className={s.next} disabled={busy}>
            {busy ? 'کمی صبر کنید…' : verify ? 'تأیید و ادامه' : 'دریافت کد تأیید'}
            <ArrowLeft size={19} />
          </button>
        </form>
      </div>
      <Link href="/" className={s.home}>
        <ChevronRight size={17} />
        بازگشت به صفحهٔ اصلی
      </Link>
    </main>
  )
}

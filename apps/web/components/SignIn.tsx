'use client'

import { AppVersion } from '@/components/AppVersion'
import { BackButton, BackLink } from '@/components/BackLink'
import { Input } from '@/components/Inputs'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ClipboardEvent,
} from 'react'
import { ArrowLeft, PencilLine, RefreshCw, Smartphone, UserRound } from 'lucide-react'
import Link from 'next/link'
import {
  api,
  ApiError,
  canCreateSalon,
  englishDigits,
  fullNameError,
  normalizeFullName,
  persianDigits,
  formatNumber,
  type Session,
} from '@/lib/api'
import { planDestination } from '@/lib/salon-routes'
import { FieldError, validation } from '@/components/Controls'
import { Brand } from './Brand'
import { PanelLoading } from './PanelLoading'
import s from './SignIn.module.css'

function destination(session: Session, register: boolean) {
  const query = new URLSearchParams(location.search)
  const next = query.get('next')
  if (session.user.isAdmin) {
    return next && /^\/(admin|dashboard\/account)(\?|$)/.test(next) ? next : '/admin'
  }
  const plan = planDestination(session, query)
  if (plan) return plan
  if (next && /^\/(admin|dashboard)([/?]|$)/.test(next)) return next
  if (register && canCreateSalon(session)) return '/dashboard/new'
  return session.salons.length ? '/dashboard' : '/dashboard/new'
}

const blank = ['', '', '', '']

export function SignIn({
  register = false,
  invite = false,
  hasSessionCookie,
}: {
  register?: boolean
  invite?: boolean
  hasSessionCookie: boolean
}) {
  const mobile = useRef<HTMLInputElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const boxes = useRef<(HTMLInputElement | null)[]>([])
  const [phone, setPhone] = useState('')
  const [digits, setDigits] = useState(blank)
  const [step, setStep] = useState<'phone' | 'code' | 'name'>('phone')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [redirecting, setRedirecting] = useState(hasSessionCookie)
  const resendAt = useRef(0)
  const [resendWait, setResendWait] = useState(0)

  const enterPanel = useCallback(
    (session: Session) => {
      location.replace(destination(session, register))
      setRedirecting(true)
    },
    [register],
  )

  useEffect(() => {
    if (!hasSessionCookie) return
    let active = true
    api<Session>('/me')
      .then((session) => {
        if (active) enterPanel(session)
      })
      .catch(() => {
        if (active) setRedirecting(false)
      })
    return () => {
      active = false
    }
  }, [enterPanel, hasSessionCookie])

  const countingDown = resendWait > 0
  useEffect(() => {
    if (!countingDown) return
    const tick = () => setResendWait(Math.max(0, Math.ceil((resendAt.current - Date.now()) / 1000)))
    const timer = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [countingDown])

  function focus(index: number) {
    const input = boxes.current[index]
    input?.focus()
    input?.select()
  }

  function updateDigits(index: number, input: string) {
    if (busy) return
    const numbers = englishDigits(input).replace(/\D/g, '')
    if (input && !numbers) {
      setError('فقط رقم وارد کنید.')
      return
    }
    const start = numbers.length >= digits.length ? 0 : index
    const next = [...digits]
    if (!numbers) next[start] = ''
    else next.splice(start, numbers.length, ...numbers.slice(0, digits.length - start))
    setDigits(next)
    setError('')
    if (numbers) focus(Math.min(digits.length - 1, start + numbers.length))
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (busy) return
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault()
      updateDigits(index - 1, '')
      focus(index - 1)
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      focus(index + (event.key === 'ArrowLeft' ? -1 : 1))
    }
  }

  function paste(event: ClipboardEvent<HTMLInputElement>, index: number) {
    event.preventDefault()
    updateDigits(index, event.clipboardData.getData('text'))
  }

  async function requestCode() {
    const message = validation.phone(phone)
    if (message) {
      setError(message)
      mobile.current?.focus()
      return
    }
    setError('')
    setBusy(true)
    try {
      await api('/auth/request', 'POST', { phone })
      setDigits(blank)
      setStep('code')
      resendAt.current = Date.now() + 30000
      setResendWait(30)
      if (step === 'code') focus(0)
    } catch {
      mobile.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  function editPhone() {
    setStep('phone')
    setName('')
    setError('')
    setResendWait(0)
    setDigits(blank)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (step === 'phone') return requestCode()
    if (step === 'name') {
      const message = fullNameError(name)
      if (message) {
        setError(message)
        nameInput.current?.focus()
        return
      }
    }
    const firstEmpty = digits.indexOf('')
    if (firstEmpty !== -1) {
      setError('کد تأیید را کامل وارد کنید.')
      focus(firstEmpty)
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await api<Session | { needsName: true }>('/auth/verify', 'POST', {
        phone,
        code: digits.join(''),
        ...(step === 'name' && { name: normalizeFullName(name) }),
      })
      if ('needsName' in result) setStep('name')
      else enterPanel(result)
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 400) {
        setError(reason.message)
        if (step === 'name' && reason.code === 'INVALID_FULL_NAME') {
          nameInput.current?.focus()
        } else {
          setStep('code')
          setDigits(blank)
          focus(0)
        }
      } else if (reason instanceof ApiError && reason.status === 403) {
        editPhone()
      }
    } finally {
      setBusy(false)
    }
  }

  if (redirecting) return <PanelLoading />

  const title = {
    phone: invite ? 'ورود به پنل همکاران' : register ? 'ساخت حساب میرای' : 'ورود به میرای',
    code: 'کد تأیید را وارد کنید',
    name: 'تکمیل ثبت‌نام',
  }
  const submitLabel = { phone: 'دریافت کد تأیید', code: 'تأیید و ادامه', name: 'ساخت حساب و ادامه' }

  return (
    <main className={s.wrap}>
      <section className={s.card}>
        <Link href="/" aria-label="میرای" className={s.brand}>
          <Brand />
        </Link>
        <div className={s.heading}>
          {step === 'phone' ? (
            <BackLink href="/" label="بازگشت به صفحهٔ اصلی" />
          ) : step === 'code' ? (
            <BackButton label="بازگشت به شماره موبایل" onClick={editPhone} disabled={busy} />
          ) : (
            <BackButton
              label="بازگشت به کد تأیید"
              disabled={busy}
              onClick={() => {
                setError('')
                setStep('code')
              }}
            />
          )}
          <h1>{title[step]}</h1>
        </div>
        {step !== 'phone' ? (
          <div className={s.number}>
            <bdi dir="ltr">{persianDigits(phone)}</bdi>
            <button type="button" className={s.edit} disabled={busy} onClick={editPhone}>
              <PencilLine size={15} aria-hidden /> ویرایش شماره
            </button>
          </div>
        ) : (
          <p>
            {invite
              ? 'شماره موبایلی را وارد کنید که سالن برای دعوت شما ثبت کرده است.'
              : register
                ? 'با هر شمارهٔ موبایل می‌توانید یک سالن ثبت کنید و شعبه‌هایش را به همان سالن اضافه کنید.'
                : 'اگر حساب ندارید، با همین شماره ثبت‌نام می‌کنید.'}
          </p>
        )}
        <form key={step} onSubmit={submit} noValidate aria-busy={busy}>
          {step === 'name' ? (
            <>
              <label htmlFor="full-name">نام و نام خانوادگی</label>
              <div className={s.entry}>
                <UserRound size={20} aria-hidden />
                <Input
                  ref={nameInput}
                  id="full-name"
                  name="name"
                  autoComplete="name"
                  autoFocus
                  placeholder="مثلاً نازنین کریمی"
                  required
                  maxLength={100}
                  readOnly={busy}
                  aria-invalid={!!error}
                  aria-describedby={error ? 'login-error' : undefined}
                  value={name}
                  onChange={(event) => {
                    const value = event.currentTarget.value
                    setName(value)
                    if (error) setError(fullNameError(value))
                  }}
                />
              </div>
            </>
          ) : step === 'code' ? (
            <div className={s.code} dir="ltr" role="group" aria-label="کد تأیید چهاررقمی">
              {digits.map((digit, index) => (
                <Input
                  key={index}
                  ref={(node) => {
                    boxes.current[index] = node
                  }}
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  autoFocus={index === 0}
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  enterKeyHint={index === digits.length - 1 ? 'done' : 'next'}
                  value={digit}
                  readOnly={busy}
                  required
                  aria-label={'رقم ' + formatNumber(index + 1)}
                  aria-invalid={!!error}
                  aria-describedby={error ? 'login-error' : undefined}
                  onFocus={(event) => event.target.select()}
                  onClick={(event) => event.currentTarget.select()}
                  onKeyDown={(event) => keyDown(event, index)}
                  onPaste={(event) => paste(event, index)}
                  onChange={(event) => updateDigits(index, event.target.value)}
                />
              ))}
            </div>
          ) : (
            <>
              <label htmlFor="mobile">شماره موبایل</label>
              <div className={s.entry}>
                <Smartphone size={20} aria-hidden />
                <Input
                  ref={mobile}
                  id="mobile"
                  name="phone"
                  type="tel"
                  dir="ltr"
                  autoFocus
                  autoComplete="tel"
                  placeholder="۰۹۱۲ ۰۰۰ ۰۰۰۰"
                  required
                  maxLength={24}
                  readOnly={busy}
                  aria-invalid={!!error}
                  aria-describedby={error ? 'login-error' : undefined}
                  value={phone}
                  onChange={(event) => {
                    const next = englishDigits(event.target.value)
                    setPhone(next)
                    if (error) setError(validation.phone(next))
                  }}
                />
              </div>
            </>
          )}
          <FieldError message={error} id="login-error" />
          <button type="submit" className={s.next} disabled={busy}>
            {busy ? 'کمی صبر کنید…' : submitLabel[step]}
            <ArrowLeft size={19} aria-hidden />
          </button>
          {step === 'code' && (
            <button className={s.resend} type="button" disabled={busy || !!resendWait} onClick={requestCode}>
              <RefreshCw size={15} aria-hidden />
              {resendWait
                ? 'درخواست دوباره تا ' + formatNumber(resendWait) + ' ثانیهٔ دیگر'
                : 'درخواست دوبارهٔ کد'}
            </button>
          )}
        </form>
      </section>
      <AppVersion />
    </main>
  )
}

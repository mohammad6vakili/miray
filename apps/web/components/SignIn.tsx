'use client'

import { AppVersion } from '@/components/AppVersion'
import { BackButton, BackLink } from '@/components/BackLink'
import { PasswordField } from '@/components/PasswordField'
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
import { ArrowLeft, RefreshCw, Smartphone } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  api,
  ApiError,
  englishDigits,
  persianDigits,
  formatNumber,
  passwordError,
  type AuthState,
} from '@/lib/api'
import { signInDestination } from '@/lib/salon-routes'
import { FieldError, validation } from '@/components/Controls'
import { Brand } from './Brand'
import { PanelLoading } from './PanelLoading'
import s from './SignIn.module.css'

const blank = ['', '', '', '']

export function SignIn({
  register = false,
  invite = false,
  hasSessionCookie,
  reset = false,
}: {
  register?: boolean
  invite?: boolean
  hasSessionCookie: boolean
  reset?: boolean
}) {
  const query = useSearchParams()
  const route = (path: string, recovery = false) => {
    const params = new URLSearchParams(query.toString())
    params.delete('reset')
    if (path === '/register') params.delete('invite')
    if (recovery) params.set('reset', '1')
    return path + (params.size ? '?' + params : '')
  }
  const mobile = useRef<HTMLInputElement>(null)
  const boxes = useRef<(HTMLInputElement | null)[]>([])
  const [resetting, setResetting] = useState(reset)
  const [resetDone, setResetDone] = useState(false)
  const [passwordIssue, setPasswordIssue] = useState('')
  const otpFlow = register || resetting
  const [phone, setPhone] = useState('')
  const [digits, setDigits] = useState(blank)
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [redirecting, setRedirecting] = useState(hasSessionCookie)
  const resendAt = useRef(0)
  const [resendWait, setResendWait] = useState(0)

  const enterPanel = useCallback(
    (state: AuthState) => {
      location.replace(signInDestination(state, new URLSearchParams(location.search), register))
      setRedirecting(true)
    },
    [register],
  )

  useEffect(() => {
    if (!hasSessionCookie) return
    let active = true
    api<AuthState>('/me')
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
      await api('/auth/request', 'POST', { phone, purpose: resetting ? 'reset' : 'signup' })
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
    setError('')
    setResendWait(0)
    setDigits(blank)
    setPasswordIssue('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const password = String(new FormData(form).get('password') ?? '')
    if (step === 'phone') {
      if (otpFlow) return requestCode()
      const mobileIssue = validation.phone(phone)
      if (mobileIssue) {
        setError(mobileIssue)
        mobile.current?.focus()
        return
      }
      if (!password) {
        setPasswordIssue('رمز عبور را وارد کنید.')
        form.querySelector<HTMLInputElement>('[name=password]')?.focus()
        return
      }
      setError('')
      setBusy(true)
      try {
        enterPanel(await api<AuthState>('/auth/login', 'POST', { phone, password }))
      } catch {
        // API errors are displayed in the existing toast.
      } finally {
        setBusy(false)
      }
      return
    }
    const firstEmpty = digits.indexOf('')
    if (firstEmpty !== -1) {
      setError('کد تأیید را کامل وارد کنید.')
      focus(firstEmpty)
      return
    }
    if (resetting) {
      const message = passwordError(password)
      if (message) {
        setPasswordIssue(message)
        form.querySelector<HTMLInputElement>('[name=password]')?.focus()
        return
      }
    }
    setBusy(true)
    setError('')
    try {
      if (resetting) {
        await api('/auth/reset', 'POST', { phone, code: digits.join(''), password })
        editPhone()
        setResetting(false)
        setResetDone(true)
        const url = new URL(window.location.href)
        url.searchParams.delete('reset')
        window.history.replaceState(null, '', url)
        return
      }
      const result = await api<AuthState>('/auth/verify', 'POST', {
        phone,
        code: digits.join(''),
      })
      enterPanel(result)
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 400) {
        setError(reason.message)
        setDigits(blank)
        focus(0)
      } else if (reason instanceof ApiError && [403, 409].includes(reason.status)) {
        editPhone()
      }
    } finally {
      setBusy(false)
    }
  }

  if (redirecting) return <PanelLoading />

  const title = {
    phone: resetting
      ? 'بازیابی رمز عبور'
      : invite
        ? 'ورود به پنل همکاران'
        : register
          ? 'ساخت حساب میرای'
          : 'ورود به میرای',
    code: resetting ? 'تعیین رمز عبور جدید' : 'کد تأیید را وارد کنید',
  }
  const submitLabel = {
    phone: otpFlow ? 'دریافت کد تأیید' : 'ورود',
    code: resetting ? 'ذخیره رمز عبور' : 'تأیید و ادامه',
  }

  return (
    <main className={s.wrap}>
      <section className={s.card}>
        <header className={s.cardHeader}>
          <div className={s.back}>
            {step === 'phone' ? (
              <BackLink
                href={resetting ? route('/login') : '/'}
                label={resetting ? 'بازگشت به ورود' : 'بازگشت به صفحهٔ اصلی'}
              />
            ) : (
              <BackButton label="بازگشت به شماره موبایل" onClick={editPhone} disabled={busy} />
            )}
          </div>
          <Link href="/" aria-label="میرای" className={s.brand}>
            <Brand />
          </Link>
        </header>
        <h1 className={s.heading}>{title[step]}</h1>
        {step === 'code' ? (
          <p className={s.number}>
            <bdi dir="ltr">{persianDigits(phone)}</bdi>
          </p>
        ) : (
          <p>
            {resetting
              ? 'کد تأیید به شمارهٔ حساب شما ارسال می‌شود.'
              : invite
                ? 'شماره موبایلی را وارد کنید که سالن برای دعوت شما ثبت کرده است.'
                : register
                  ? 'با هر شمارهٔ موبایل می‌توانید یک سالن ثبت کنید و شعبه‌هایش را به همان سالن اضافه کنید.'
                  : 'با شماره موبایل و رمز عبور وارد شوید.'}
          </p>
        )}
        <form key={step + (resetting ? '-reset' : '')} onSubmit={submit} noValidate aria-busy={busy}>
          {step === 'code' ? (
            <>
              {resetting && <p className={s.codeLabel}>کد تأیید</p>}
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
            </>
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
                  autoComplete={otpFlow ? 'tel' : 'username'}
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
          {((step === 'phone' && !otpFlow) || (step === 'code' && resetting)) && (
            <div className={s.password}>
              <PasswordField
                name="password"
                label={resetting ? 'رمز عبور جدید' : 'رمز عبور'}
                autoComplete={resetting ? 'new-password' : 'current-password'}
                readOnly={busy}
                required
                hint={resetting ? 'دست‌کم ۱۲ نویسه' : undefined}
                aria-invalid={!!passwordIssue}
                aria-describedby={passwordIssue ? 'auth-password-error' : undefined}
                onChange={() => setPasswordIssue('')}
                message={<FieldError id="auth-password-error" message={passwordIssue} />}
              />
            </div>
          )}
          {resetDone && (
            <p className={s.saved} role="status">
              رمز عبور ذخیره شد. حالا وارد شوید.
            </p>
          )}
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
        {step === 'phone' && !otpFlow && (
          <div className={s.help}>
            <Link href={route('/login', true)}>فراموشی رمز عبور</Link>
            {!invite && <Link href={route('/register')}>ساخت حساب</Link>}
          </div>
        )}
        {register && step === 'phone' && (
          <div className={s.help}>
            <Link href={route('/login')}>ورود به حساب</Link>
          </div>
        )}
      </section>
      <AppVersion />
    </main>
  )
}

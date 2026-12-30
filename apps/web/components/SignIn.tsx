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
import { ArrowLeft, BriefcaseBusiness, CalendarDays, RefreshCw, Smartphone, UserRound } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  api,
  ApiError,
  englishDigits,
  persianDigits,
  formatNumber,
  fullNameError,
  normalizeFullName,
  passwordError,
  type AuthStart,
  type AuthState,
  type SalonPortal,
  type SalonEntryRole,
  type SalonRoleChoice,
} from '@/lib/api'
import { normalizePhone } from '@/lib/numbers'
import { signInDestination } from '@/lib/salon-routes'
import { FieldError, validation } from '@/components/Controls'
import { Brand } from './Brand'
import { PanelLoading } from './PanelLoading'
import s from './SignIn.module.css'

const blank = ['', '', '', '']
const incompleteCode = 'کد تأیید را کامل وارد کنید.'
const roleCards = {
  owner: { title: 'مدیر سالن', text: 'مدیریت سالن، تیم و اشتراک', Icon: BriefcaseBusiness },
  staff: { title: 'عضو تیم سالن', text: 'انجام کارها با دسترسی تعیین‌شده', Icon: BriefcaseBusiness },
  provider: { title: 'خدمت‌دهنده', text: 'مشاهدهٔ برنامه و حساب کاری', Icon: CalendarDays },
  customer: { title: 'مشتری سالن', text: 'ورود با کد پیامک به حساب مشتری', Icon: UserRound },
}

export function SignIn({
  register = false,
  invite = false,
  hasSessionCookie,
  reset = false,
  portal = null,
}: {
  register?: boolean
  invite?: boolean
  hasSessionCookie: boolean
  reset?: boolean
  portal?: SalonPortal | null
}) {
  const query = useSearchParams()
  const switchTo = portal && query.get('reauth') === '1' ? query.get('switch') : null
  const desired = switchTo && Object.hasOwn(roleCards, switchTo) ? (switchTo as SalonEntryRole) : null
  const intent = portal ? (desired === 'customer' ? 'customer' : 'entry') : register ? 'setup' : 'workspace'
  const loginHref = (recovery = false) => {
    const params = new URLSearchParams(query.toString())
    params.delete('reset')
    if (recovery) params.set('reset', '1')
    return (register ? '/register' : '/login') + (params.size ? '?' + params : '')
  }
  const mobile = useRef<HTMLInputElement>(null)
  const boxes = useRef<(HTMLInputElement | null)[]>([])
  const [resetting, setResetting] = useState(reset)
  const [resetDone, setResetDone] = useState(false)
  const [passwordIssue, setPasswordIssue] = useState('')
  const [nameIssue, setNameIssue] = useState('')
  const [confirmationIssue, setConfirmationIssue] = useState('')
  const [phone, setPhone] = useState('')
  const phoneEdited = useRef(false)
  const [digits, setDigits] = useState(blank)
  const [step, setStep] = useState<'phone' | 'password' | 'code' | 'role'>('phone')
  const [roles, setRoles] = useState<SalonEntryRole[]>([])
  const [customerDetails, setCustomerDetails] = useState<Pick<AuthStart, 'needsName' | 'joining'>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [redirecting, setRedirecting] = useState(hasSessionCookie)
  const resendAt = useRef(0)
  const [resendWait, setResendWait] = useState(0)

  const enterPanel = useCallback((state: AuthState, role?: SalonEntryRole) => {
    const params = new URLSearchParams(location.search)
    if ((role === 'staff' || role === 'owner') && !params.has('next')) params.set('next', '/dashboard')
    location.replace(signInDestination(state, params))
    setRedirecting(true)
  }, [])

  useEffect(() => {
    if (!desired || resetting) return
    const request = new AbortController()
    api<AuthState>('/me', 'GET', undefined, request.signal, { quiet: true })
      .then((session) => {
        if ('user' in session && !phoneEdited.current) setPhone(session.user.phone)
      })
      .catch(() => {})
    return () => request.abort()
  }, [desired, resetting])

  useEffect(() => {
    if (!hasSessionCookie) return
    let active = true
    api<AuthState>(register ? '/auth/setup' : '/me')
      .then((session) => {
        if (!active) return
        const requestedCustomer = new URLSearchParams(location.search).get('as') === 'customer'
        if (portal && ('needsSalon' in session || (requestedCustomer && !session.customer)))
          setRedirecting(false)
        else enterPanel(session)
      })
      .catch(() => {
        if (active) setRedirecting(false)
      })
    return () => {
      active = false
    }
  }, [enterPanel, hasSessionCookie, portal, register])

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
    setError(error === incompleteCode && next.includes('') ? incompleteCode : '')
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

  async function continueWithPhone() {
    if (busy) return
    const message = validation.phone(phone)
    if (message) {
      setError(message)
      mobile.current?.focus()
      return
    }
    setError('')
    setBusy(true)
    try {
      const mobileNumber = normalizePhone(phone)
      let next: AuthStart = { step: 'code' }
      if (resetting || step === 'code') {
        await api('/auth/request', 'POST', {
          phone: mobileNumber,
          ...(resetting ? { purpose: 'reset', intent } : { intent: portal ? 'customer' : intent }),
        })
      } else {
        next = await api<AuthStart>('/auth/start', 'POST', {
          phone: mobileNumber,
          intent,
          ...(desired === 'customer' ? { fromAccount: true } : {}),
        })
        setCustomerDetails(next)
        if (next.step === 'password-setup') {
          await api('/auth/request', 'POST', { phone: mobileNumber, purpose: 'reset', intent })
          setResetting(true)
          next = { step: 'code' }
        }
      }
      setPhone(mobileNumber)
      setDigits(blank)
      setStep(next.step === 'password' ? 'password' : 'code')
      if (next.step === 'code') {
        resendAt.current = Date.now() + 30000
        setResendWait(30)
        if (step === 'code') focus(0)
      } else {
        setResendWait(0)
      }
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
    setNameIssue('')
    setConfirmationIssue('')
    setResetDone(false)
  }

  function returnFromRecovery() {
    editPhone()
    setResetting(false)
    setStep('password')
  }

  async function completeRole(role: SalonEntryRole) {
    const result = await api<AuthStart | { ok: true }>('/auth/role', 'POST', { role })
    if ('step' in result) {
      setCustomerDetails(result)
      setDigits(blank)
      resendAt.current = Date.now() + 30000
      setResendWait(30)
      setStep('code')
    } else enterPanel(await api<AuthState>('/me'), role)
  }

  async function chooseRole(role: SalonEntryRole) {
    if (busy) return
    setBusy(true)
    try {
      await completeRole(role)
    } catch (reason) {
      if (reason instanceof ApiError && [401, 403].includes(reason.status)) editPhone()
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (step === 'phone') return continueWithPhone()
    if (step === 'role') return
    const form = event.currentTarget
    const fields = new FormData(form)
    const password = String(fields.get('password') ?? '')
    if (step === 'password') {
      if (!password) {
        setPasswordIssue('رمز عبور را وارد کنید.')
        form.querySelector<HTMLInputElement>('[name=password]')?.focus()
        return
      }
      setError('')
      setBusy(true)
      try {
        const result = await api<AuthState | SalonRoleChoice>('/auth/login', 'POST', {
          phone,
          password,
          intent,
        })
        if ('roles' in result) {
          form.reset()
          setRoles(result.roles)
          setStep('role')
          if (desired && result.roles.includes(desired)) await completeRole(desired)
        } else enterPanel(result)
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 401) setPasswordIssue(reason.message)
      } finally {
        setBusy(false)
      }
      return
    }
    const firstEmpty = digits.indexOf('')
    const name = normalizeFullName(String(fields.get('name') ?? ''))
    const enrolling = !!portal && !resetting && customerDetails.needsName
    const nameError = enrolling ? fullNameError(name) : ''
    const newPasswordError = resetting ? passwordError(password) : ''
    const repeatError = resetting
      ? validation.passwordConfirmation(String(fields.get('confirmation') ?? ''), password)
      : ''
    setError(firstEmpty === -1 ? '' : incompleteCode)
    setNameIssue(nameError)
    setPasswordIssue(newPasswordError)
    setConfirmationIssue(repeatError)
    if (firstEmpty !== -1 || nameError || newPasswordError || repeatError) {
      if (firstEmpty !== -1) focus(firstEmpty)
      else
        form
          .querySelector<HTMLInputElement>(
            nameError ? '[name=name]' : newPasswordError ? '[name=password]' : '[name=confirmation]',
          )
          ?.focus()
      return
    }
    setBusy(true)
    try {
      if (resetting) {
        await api('/auth/reset', 'POST', { phone, code: digits.join(''), password, intent })
        returnFromRecovery()
        setResetDone(true)
        const url = new URL(window.location.href)
        url.searchParams.delete('reset')
        window.history.replaceState(null, '', url)
        return
      }
      const result = await api<AuthState>('/auth/verify', 'POST', {
        phone,
        code: digits.join(''),
        intent: portal ? 'customer' : intent,
        ...(enrolling && { name }),
      })
      enterPanel(result)
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 400) {
        setError(reason.message)
        setDigits(blank)
        focus(0)
      } else if (reason instanceof ApiError) {
        if (!resetting && reason.status === 409) {
          editPhone()
          setStep('password')
        } else if (reason.status === 403) editPhone()
      }
    } finally {
      setBusy(false)
    }
  }

  if (redirecting) return <PanelLoading />

  const newCustomer = step === 'code' && !!portal && !resetting && customerDetails.needsName
  const title = {
    phone: resetting
      ? 'بازیابی رمز عبور'
      : desired
        ? 'ورود به‌عنوان ' + roleCards[desired].title
        : portal
          ? 'ورود یا ثبت‌نام در سالن'
          : register
            ? 'ساخت سالن'
            : 'ورود مدیر میرای',
    password: 'رمز عبور را وارد کنید',
    code: resetting
      ? 'تعیین رمز عبور جدید'
      : newCustomer
        ? 'ساخت حساب مشتری'
        : customerDetails.joining
          ? 'تأیید شماره برای ثبت‌نام'
          : 'کد تأیید را وارد کنید',
    role: 'با چه نقشی وارد می‌شوید؟',
  }
  const submitLabel = {
    phone: resetting ? 'دریافت کد تأیید' : 'ادامه',
    password: portal ? 'ادامه' : 'ورود',
    code: resetting ? 'ذخیره رمز عبور' : 'تأیید و ادامه',
  }

  return (
    <main className={s.wrap}>
      <section className={s.card}>
        <header className={s.cardHeader}>
          <div className={s.back}>
            {step === 'phone' && resetting && !reset ? (
              <BackButton label="بازگشت به ورود" onClick={returnFromRecovery} disabled={busy} />
            ) : step === 'phone' ? (
              <BackLink
                href={resetting ? loginHref() : '/'}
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
        {step !== 'phone' ? (
          <p className={s.number}>
            <bdi dir="ltr">{persianDigits(phone)}</bdi>
          </p>
        ) : (
          <p>
            {resetting
              ? 'کد تأیید به شمارهٔ حساب شما ارسال می‌شود.'
              : invite
                ? 'شماره موبایلی را وارد کنید که سالن برای دعوت شما ثبت کرده است.'
                : portal
                  ? portal.name
                  : 'شمارهٔ موبایل خود را وارد کنید تا ادامه دهید.'}
          </p>
        )}
        {step === 'role' ? (
          <div className={s.roles} aria-busy={busy}>
            {roles.map((role, index) => {
              const { title, text, Icon } = roleCards[role]
              return (
                <button
                  key={role}
                  type="button"
                  autoFocus={index === 0}
                  disabled={busy}
                  onClick={() => void chooseRole(role)}
                >
                  <Icon size={20} aria-hidden />
                  <span>
                    <strong>{title}</strong>
                    <small>{text}</small>
                  </span>
                  <ArrowLeft size={17} aria-hidden />
                </button>
              )
            })}
          </div>
        ) : (
          <form key={step + (resetting ? '-reset' : '')} onSubmit={submit} noValidate aria-busy={busy}>
            {step === 'code' ? (
              <>
                {(resetting || newCustomer) && <p className={s.codeLabel}>کد تأیید</p>}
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
            ) : step === 'phone' ? (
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
                    autoComplete={resetting ? 'tel' : 'username'}
                    placeholder="۰۹۱۲ ۰۰۰ ۰۰۰۰"
                    required
                    maxLength={24}
                    readOnly={busy}
                    aria-invalid={!!error}
                    aria-describedby={error ? 'login-error' : undefined}
                    value={phone}
                    onChange={(event) => {
                      phoneEdited.current = true
                      const next = englishDigits(event.target.value)
                      setPhone(next)
                      if (error) setError(validation.phone(next))
                    }}
                  />
                </div>
              </>
            ) : (
              <input type="hidden" name="phone" autoComplete="username" value={phone} />
            )}
            <FieldError message={error} id="login-error" />
            {newCustomer && (
              <div className={s.password}>
                <label htmlFor="customer-name">نام و نام خانوادگی</label>
                <Input
                  id="customer-name"
                  name="name"
                  autoComplete="name"
                  maxLength={100}
                  readOnly={busy}
                  aria-invalid={!!nameIssue}
                  aria-describedby={nameIssue ? 'customer-name-error' : undefined}
                  onChange={(event) => nameIssue && setNameIssue(fullNameError(event.currentTarget.value))}
                />
                <FieldError message={nameIssue} id="customer-name-error" />
              </div>
            )}
            {(step === 'password' || (step === 'code' && resetting)) && (
              <div className={s.password}>
                <PasswordField
                  name="password"
                  label={resetting ? 'رمز عبور جدید' : 'رمز عبور'}
                  autoComplete={resetting ? 'new-password' : 'current-password'}
                  autoFocus={step === 'password'}
                  readOnly={busy}
                  required
                  aria-invalid={!!passwordIssue}
                  aria-describedby={passwordIssue ? 'auth-password-error' : undefined}
                  onChange={({ currentTarget }) => {
                    const { form, value } = currentTarget
                    setPasswordIssue(resetting && passwordIssue ? passwordError(value) : '')
                    if (confirmationIssue && form) {
                      const confirmation = String(new FormData(form).get('confirmation') ?? '')
                      setConfirmationIssue(validation.passwordConfirmation(confirmation, value))
                    }
                  }}
                  message={<FieldError id="auth-password-error" message={passwordIssue} />}
                />
              </div>
            )}
            {step === 'code' && resetting && (
              <div className={s.password}>
                <PasswordField
                  name="confirmation"
                  label="تکرار رمز عبور جدید"
                  autoComplete="new-password"
                  readOnly={busy}
                  required
                  aria-invalid={!!confirmationIssue}
                  aria-describedby={confirmationIssue ? 'auth-confirmation-error' : undefined}
                  onChange={({ currentTarget }) => {
                    const { form, value } = currentTarget
                    if (!confirmationIssue || !form) return
                    const password = String(new FormData(form).get('password') ?? '')
                    setConfirmationIssue(validation.passwordConfirmation(value, password))
                  }}
                  message={<FieldError id="auth-confirmation-error" message={confirmationIssue} />}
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
              <button
                className={s.resend}
                type="button"
                disabled={busy || !!resendWait}
                onClick={continueWithPhone}
              >
                <RefreshCw size={15} aria-hidden />
                {resendWait
                  ? 'درخواست دوباره تا ' + formatNumber(resendWait) + ' ثانیهٔ دیگر'
                  : 'درخواست دوبارهٔ کد'}
              </button>
            )}
          </form>
        )}
        {step === 'password' && (
          <div className={s.help}>
            <Link
              href={loginHref(true)}
              onNavigate={(event) => {
                event.preventDefault()
                if (busy) return
                setResetting(true)
                editPhone()
              }}
            >
              فراموشی رمز عبور
            </Link>
          </div>
        )}
      </section>
      <AppVersion />
    </main>
  )
}

'use client'

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { AlertCircle, CheckCircle2, Info, LoaderCircle, X } from 'lucide-react'
import { ApiError, plans, type Salon, type Session, type Plan } from '@/lib/api'
import { FieldError, toast } from '@/components/Controls'
import s from './dashboard.module.css'

type DashboardContext = Session & {
  salon: Salon | null
  saveSalon: (salon: Salon) => void
  saveName: (name: string) => void
  refresh: () => Promise<void>
  logout: () => Promise<void>
  loggingOut: boolean
}
export const Dashboard = createContext<DashboardContext | null>(null)
export function useDashboard() {
  const context = useContext(Dashboard)
  if (!context) throw new Error('Missing dashboard context')
  return context
}

export function redirectLogin() {
  window.location.replace(
    '/login?next=' + encodeURIComponent(window.location.pathname + window.location.search),
  )
}

export function errorMessage(err: unknown) {
  if (err instanceof ApiError) {
    if (err.status === 401) redirectLogin()
    return err.message
  }
  return 'ارتباط با میرای برقرار نشد. اینترنت را بررسی و دوباره تلاش کنید.'
}

// API failures are already announced globally. Only handle lost sessions and local exceptions here.
export function handleFailure(err: unknown) {
  if (!(err instanceof ApiError)) toast('درخواست انجام نشد. دوباره تلاش کنید.')
  else if (err.status === 401) redirectLogin()
}

export function useValidation<K extends string>(rules: Record<K, (value: string) => string>) {
  const id = useId()
  const [errors, setErrors] = useState<Partial<Record<K, string>>>({})
  function validate(form: HTMLFormElement) {
    const data = new FormData(form)
    const next: Partial<Record<K, string>> = {}
    let first: K | undefined
    for (const name of Object.keys(rules) as K[]) {
      const error = rules[name](String(data.get(name) ?? ''))
      if (error) {
        next[name] = error
        first ??= name
      }
    }
    setErrors(next)
    if (first) form.querySelector<HTMLElement>('[name="' + first + '"]')?.focus()
    return !first
  }
  function input(name: K) {
    return {
      name,
      'aria-invalid': !!errors[name],
      'aria-describedby': errors[name] ? id + name : undefined,
      onInput(event: FormEvent<HTMLInputElement | HTMLTextAreaElement>) {
        if (errors[name]) {
          const error = rules[name](event.currentTarget.value)
          setErrors((previous) => ({ ...previous, [name]: error }))
        }
      },
    }
  }
  function message(name: K) {
    return <FieldError message={errors[name]} id={id + name} />
  }
  return { validate, input, message }
}

export const fa = (value: number) => value.toLocaleString('fa-IR')
const formatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'Asia/Tehran',
})
export const date = (value: string) => formatter.format(new Date(value))
export const planName = (id: Plan | null) => plans.find((p) => p.id === id)?.name
export const isActive = (salon: Salon) =>
  !!salon.plan && !!salon.expiresAt && Date.parse(salon.expiresAt) > Date.now() && !salon.suspended
export const domainLabel = (salon: Salon) => {
  if (salon.domainStatus === 'pending') return 'در حال بررسی'
  if (salon.domainStatus === 'rejected') return 'نیاز به اصلاح'
  if (salon.domainStatus === 'active') return isActive(salon) && salon.plan !== 'base' ? 'متصل' : 'غیرفعال'
  return 'دامنهٔ اختصاصی ندارید'
}

export function PageTitle({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <header className={s.title}>
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </header>
  )
}

export function Notice({
  children,
  kind = 'hint',
}: {
  children: ReactNode
  kind?: 'error' | 'success' | 'hint'
}) {
  if (!children) return null
  const Icon = kind === 'error' ? AlertCircle : kind === 'success' ? CheckCircle2 : Info
  return (
    <div className={s[kind]} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon size={19} aria-hidden />
      <div>{children}</div>
    </div>
  )
}

export function Loading() {
  return (
    <div role="status" aria-label="در حال دریافت اطلاعات" className={s.row}>
      <LoaderCircle className={s.spin} size={25} aria-hidden />
    </div>
  )
}

export function Dialog({
  children,
  title,
  close,
  busy = false,
}: {
  children: ReactNode
  title: string
  close: () => void
  busy?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      node.close()
      document.body.style.overflow = old
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      aria-labelledby={titleId}
      onClick={(event) => {
        if (busy || event.target !== event.currentTarget) return
        const box = event.currentTarget.getBoundingClientRect()
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        )
          close()
      }}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) close()
      }}
    >
      <div className={s.between}>
        <h2 id={titleId}>{title}</h2>
        <button type="button" className={s.close} onClick={close} aria-label="بستن" disabled={busy}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

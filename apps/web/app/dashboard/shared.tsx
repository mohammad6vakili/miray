'use client'

import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import {
  activePlan,
  ApiError,
  formatNumber,
  hasFeature,
  plans,
  type Salon,
  type SalonCreated,
  type PendingRegistration,
  type Session,
  type Plan,
} from '@/lib/api'
import type { PlanChoice } from '@/lib/salon-routes'
import { BackButton, BackLink, type BackAction, type BackDestination } from '@/components/BackLink'
import { Modal } from '@/components/Modal'
import { FieldError, toast } from '@/components/Controls'
import s from './dashboard.module.css'

type DashboardContext = Session & {
  salon: Salon | null
  canCreate: boolean
  saveSalon: (salon: Salon) => void
  saveName: (name: string) => void
  finishSetup: (salon: SalonCreated, choice: PlanChoice | null) => void
  refresh: () => Promise<void>
}
type RegistrationContext = PendingRegistration & Pick<DashboardContext, 'refresh' | 'finishSetup'>
export const Dashboard = createContext<DashboardContext | RegistrationContext | null>(null)
export function useDashboard() {
  const context = useContext(Dashboard)
  if (!context || 'needsSalon' in context) throw new Error('Missing dashboard context')
  return context
}

export function useSalonSetup() {
  const context = useContext(Dashboard)
  if (!context) throw new Error('Missing salon setup context')
  const { finishSetup, refresh } = context
  if ('needsSalon' in context)
    return { phone: context.phone, name: '', salon: null, finishSetup, refresh, needsPassword: true }
  const { user, salon } = context
  return { phone: user.phone, name: user.name, salon, finishSetup, refresh, needsPassword: false }
}

// A subscription or free SMS month can outlast the browser's maximum timeout.
export function usePeriodEnd(until: string | null | undefined, reload: () => void) {
  const onEnd = useEffectEvent(reload)
  useEffect(() => {
    if (!until) return
    const end = Date.parse(until)
    if (end <= Date.now()) return
    let timer: number
    function schedule() {
      const left = end - Date.now()
      if (left > 0) timer = window.setTimeout(schedule, Math.min(left + 100, 2_000_000_000))
      else onEnd()
    }
    schedule()
    return () => window.clearTimeout(timer)
  }, [until])
}

export function redirectLogin() {
  const { pathname, search } = window.location
  const customer = pathname === '/dashboard/customer' || new URLSearchParams(search).get('as') === 'customer'
  const params = new URLSearchParams({ next: pathname + search })
  if (customer) params.set('as', 'customer')
  window.location.replace((pathname === '/dashboard/new' ? '/register' : '/login') + '?' + params)
}

export function errorMessage(err: unknown) {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      redirectLogin()
      return ''
    }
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
  function validate(form: HTMLFormElement, focus = true) {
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
    if (first && focus) form.querySelector<HTMLElement>('[name="' + first + '"]')?.focus()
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

export const fa = formatNumber
const formatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'Asia/Tehran',
})
export const date = (value: string) => formatter.format(new Date(value))
const clock = new Intl.DateTimeFormat('fa-IR', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Tehran',
})
export const dateTime = (value: string) => date(value) + '، ساعت ' + clock.format(new Date(value))
export const planName = (id: Plan | null) => plans.find((p) => p.id === id)?.name
export const isActive = (salon: Salon) => !!activePlan(salon)
export const domainLabel = (salon: Salon) => {
  if (salon.domain && salon.domainStatus !== 'rejected' && !hasFeature(salon, 'domain')) return 'غیرفعال'
  if (salon.domainStatus === 'pending') return 'در حال بررسی'
  if (salon.domainStatus === 'rejected') return 'نیاز به اصلاح'
  if (salon.domainStatus === 'active') return 'متصل'
  return 'دامنهٔ اختصاصی ندارید'
}

export function PageTitle({
  title,
  back,
  description,
  children,
}: {
  title: string
  back?: BackDestination
  description?: ReactNode
  children?: ReactNode
}) {
  const heading = (
    <div>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
  )
  return (
    <header className={s.title}>
      {back ? (
        <div className={s.row}>
          <BackLink {...back} />
          {heading}
        </div>
      ) : (
        heading
      )}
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

export function Dialog({
  children,
  back,
  title,
  close,
  className,
  busy = false,
}: {
  children: ReactNode
  title: string
  back?: BackAction
  className?: string
  close: () => void
  busy?: boolean
}) {
  const titleId = useId()
  return (
    <Modal
      className={className ? s.dialog + ' ' + className : s.dialog}
      titleId={titleId}
      busy={busy}
      onClose={close}
    >
      <div className={s.between}>
        <div className={s.row}>
          {back && <BackButton {...back} disabled={busy || back.disabled} />}
          <h2 id={titleId}>{title}</h2>
        </div>
        <button type="button" className={s.close} onClick={close} aria-label="بستن" disabled={busy}>
          <X size={20} />
        </button>
      </div>
      {children}
    </Modal>
  )
}

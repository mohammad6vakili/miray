'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { PanelLoading } from '@/components/PanelLoading'
import { api, ApiError, type SalonCreated, type SalonLaunch, type SalonLaunchStatus } from '@/lib/api'
import { loginDestination, setupDestination, type PlanChoice } from '@/lib/salon-routes'
import { isTemporaryLaunchError, LaunchWait, useLaunchRetry } from './useLaunchRetry'
import d from '../dashboard/dashboard.module.css'

const quiet = { quiet: true }

export function launchUrl(origin: string, requestId: string, choice: PlanChoice | null, renewals = 0) {
  const target = new URL('/launch', origin)
  target.search = new URL(setupDestination(choice), origin).search
  target.searchParams.set('request', requestId)
  if (renewals) target.searchParams.set('renewals', String(renewals))
  return target
}

type Draft = { [key: string]: string | undefined }

async function readyOnDevice(origin: string, salonId: string, signal: AbortSignal) {
  try {
    const response = await fetch(new URL('/launch/ready', origin), {
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    })
    if (!response.ok || (await response.json()).salonId !== salonId)
      throw new LaunchWait('آدرس سالن هنوز پاسخ نمی‌دهد.')
  } catch {
    signal.throwIfAborted()
    throw new LaunchWait('آدرس سالن هنوز پاسخ نمی‌دهد.')
  }
}

export function PlatformLaunch({
  requestId,
  choice,
  renewals = 0,
  draft,
  onEdit,
}: {
  requestId: string
  choice: PlanChoice | null
  renewals?: number
  draft?: Draft
  onEdit?: (error: unknown) => void
}) {
  const [ready, setReady] = useState(false)
  const saved = useRef<Extract<SalonLaunchStatus, { status: 'ready' }>>(null)
  const path = '/salons/launch/' + requestId

  const progress = useLaunchRetry(async (signal) => {
    if (!saved.current) {
      const status = await api<SalonLaunchStatus>(path, 'GET', undefined, signal, quiet)
      if (status.status === 'ready') saved.current = status
      else if (draft) {
        const salon = await api<SalonCreated>('/salons', 'POST', { ...draft, requestId }, signal, quiet)
        saved.current = { status: 'ready', salonId: salon.id, origin: salon.launch.origin }
      } else throw new LaunchWait('منتظر دریافت نتیجهٔ ثبت سالن هستیم.')
      setReady(true)
    }

    const { origin, salonId } = saved.current
    await readyOnDevice(origin, salonId, signal)
    const grant = await api<SalonLaunch>(path, 'POST', {}, signal, quiet)
    const target = launchUrl(grant.origin, requestId, choice, renewals)
    target.searchParams.set('source', window.location.hostname)
    target.hash = grant.token
    signal.throwIfAborted()
    window.location.replace(target)
  })

  const temporary = isTemporaryLaunchError(progress.error)
  const issue = progress.error instanceof Error ? progress.error.message : undefined
  const expired = progress.error instanceof ApiError && [401, 403].includes(progress.error.status)
  const edit = onEdit && !ready && !temporary && !expired
  const options = new URLSearchParams()
  if (choice) {
    options.set('plan', choice.plan)
    options.set('months', String(choice.months))
  }
  const register = '/register' + (options.size ? '?' + options : '')
  const destination = saved.current && new URL(setupDestination(choice), saved.current.origin)
  const login =
    destination && new URL(loginDestination(destination.pathname, destination.search), destination).href
  return (
    <PanelLoading
      title={ready ? 'سالن ثبت شد. در حال آماده‌سازی آدرس سالن…' : 'در حال ثبت سالن شما…'}
      detail={temporary ? issue + ' دوباره تلاش می‌کنیم.' : issue}
      waiting={progress.waiting}
      overlay={!!draft}
    >
      {progress.error ? (
        <>
          {edit ? (
            <button className={d.secondary} onClick={() => onEdit(progress.error)}>
              ویرایش اطلاعات
            </button>
          ) : !expired ? (
            <button className={d.secondary} onClick={progress.retry}>
              تلاش دوباره
            </button>
          ) : null}
          {expired && login ? (
            <Link className={d.primary} href={login}>
              ورود به سالن
            </Link>
          ) : expired || !draft ? (
            <Link className={d.textAction} href={register}>
              بازگشت به ساخت سالن
            </Link>
          ) : null}
        </>
      ) : null}
    </PanelLoading>
  )
}

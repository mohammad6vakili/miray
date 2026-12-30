'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { PanelLoading } from '@/components/PanelLoading'
import { api, ApiError, type SalonCreated, type SalonLaunch, type SalonLaunchStatus } from '@/lib/api'
import { launchQuery, loginDestination, setupDestination, type PlanChoice } from '@/lib/salon-routes'
import { isTemporaryLaunchError, LaunchWait, useLaunchRetry } from './useLaunchRetry'
import s from '@/components/PanelLoading.module.css'

const quiet = { quiet: true }

export function launchUrl(origin: string, requestId: string, choice: PlanChoice | null) {
  const target = new URL('/launch', origin)
  target.search = launchQuery(requestId, choice).toString()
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
    if (response.ok && (await response.json()).salonId === salonId) return
  } catch {
    signal.throwIfAborted()
  }
  throw new LaunchWait('آدرس سالن هنوز پاسخ نمی‌دهد.')
}

function enterSalon(grant: SalonLaunch, requestId: string, choice: PlanChoice | null) {
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = new URL('/launch/enter', grant.origin).href
  form.hidden = true
  const fields = launchQuery(requestId, choice)
  fields.set('token', grant.token)
  for (const [name, value] of fields) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = name
    input.value = value
    form.append(input)
  }
  document.body.append(form)
  form.submit()
}

export function PlatformLaunch({
  requestId,
  choice,
  draft,
  onEdit,
}: {
  requestId: string
  choice: PlanChoice | null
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
    signal.throwIfAborted()
    enterSalon(grant, requestId, choice)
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
  const recovering = progress.error && !progress.waiting
  return (
    <PanelLoading
      launch
      title={
        recovering
          ? ready
            ? 'ورود خودکار به سالن کامل نشد'
            : 'راه‌اندازی سالن کامل نشد'
          : ready
            ? 'در حال آماده‌سازی آدرس سالن…'
            : 'در حال ثبت سالن شما…'
      }
      detail={temporary ? issue + ' دوباره تلاش می‌کنیم.' : issue}
      waiting={progress.waiting}
      overlay={!!draft}
    >
      {progress.error ? (
        <>
          {(expired || !draft) && !(expired && login) && (
            <Link className={s.launchSecondary} href={register}>
              بازگشت به ساخت سالن
            </Link>
          )}
          {edit ? (
            <button type="button" className={s.launchPrimary} onClick={() => onEdit(progress.error)}>
              ویرایش اطلاعات
            </button>
          ) : !expired ? (
            <button
              type="button"
              className={s.launchPrimary}
              aria-disabled={progress.running}
              onClick={progress.retry}
            >
              تلاش دوباره
            </button>
          ) : null}
          {expired && login ? (
            <Link className={s.launchPrimary} href={login}>
              ورود به سالن
            </Link>
          ) : null}
        </>
      ) : null}
    </PanelLoading>
  )
}

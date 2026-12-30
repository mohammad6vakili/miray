'use client'

import Link from 'next/link'
import { PanelLoading } from '@/components/PanelLoading'
import { api, ApiError, type Session } from '@/lib/api'
import { dashboardSalon, loginDestination, setupDestination, type PlanChoice } from '@/lib/salon-routes'
import { launchUrl } from './PlatformLaunch'
import { isTemporaryLaunchError, LaunchWait, useLaunchRetry } from './useLaunchRetry'
import d from '../dashboard/dashboard.module.css'

const quiet = { quiet: true }

export function LaunchSalon({
  platform,
  requestId,
  choice,
  renewals,
}: {
  platform: string
  requestId: string | null
  choice: PlanChoice | null
  renewals: number
}) {
  const destination = setupDestination(choice)
  const next = (count: number) => (requestId ? launchUrl(platform, requestId, choice, count).href : undefined)
  const progress = useLaunchRetry(async (signal) => {
    const token = location.hash.slice(1)
    if (token) {
      try {
        await api('/auth/launch', 'POST', { token }, signal, quiet)
        signal.throwIfAborted()
        return location.replace(destination)
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) throw new LaunchWait()
        if (!(err instanceof ApiError) || err.status !== 401) throw err
      }
    }

    // A lost response may have delivered the owner's cookie before its body was interrupted.
    const session = await api<Session>('/me', 'GET', undefined, signal, quiet).catch((err: unknown) => {
      if (err instanceof ApiError && [401, 403].includes(err.status)) return null
      if (err instanceof ApiError && err.status === 404) throw new LaunchWait()
      throw err
    })
    signal.throwIfAborted()
    const salon = session && dashboardSalon(session)
    if (salon && !salon.staff) return location.replace(destination)
    const retryAt = renewals < 2 && next(renewals + 1)
    if (retryAt) return location.replace(retryAt)
    history.replaceState(null, '', location.pathname + location.search)
    throw new ApiError(401, 'برای ادامه، وارد سالن شوید یا دوباره راه‌اندازی را امتحان کنید.')
  })

  const temporary = isTemporaryLaunchError(progress.error)
  const login = new URL(destination, 'https://miray.invalid')
  const fallback = loginDestination(login.pathname, login.search) + '&reauth=1'
  return (
    <PanelLoading
      title="در حال باز کردن پنل سالن شما…"
      waiting={progress.waiting}
      detail={
        progress.error
          ? temporary
            ? 'ارتباط موقتاً قطع شده است. دوباره تلاش می‌کنیم.'
            : 'برای ادامه می‌توانید دوباره تلاش کنید یا وارد پنل سالن شوید.'
          : undefined
      }
    >
      {!!progress.error && (
        <>
          {temporary ? (
            <button className={d.secondary} onClick={progress.retry}>
              تلاش دوباره
            </button>
          ) : (
            <>
              {requestId && (
                <Link className={d.secondary} href={next(0)!}>
                  تلاش دوباره
                </Link>
              )}
              <Link className={d.primary} href={fallback}>
                ورود به سالن
              </Link>
            </>
          )}
        </>
      )}
    </PanelLoading>
  )
}

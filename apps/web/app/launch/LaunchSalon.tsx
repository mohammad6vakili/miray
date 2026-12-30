'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { PanelLoading } from '@/components/PanelLoading'
import s from '@/components/PanelLoading.module.css'
import { api, ApiError, type Session } from '@/lib/api'
import { dashboardSalon, loginDestination, setupDestination, type PlanChoice } from '@/lib/salon-routes'
import { launchUrl } from './PlatformLaunch'
import { isTemporaryLaunchError, LaunchWait, useLaunchRetry } from './useLaunchRetry'

const quiet = { quiet: true }

export function LaunchSalon({
  platform,
  requestId,
  choice,
}: {
  platform: string
  requestId: string | null
  choice: PlanChoice | null
}) {
  const router = useRouter()
  const destination = setupDestination(choice)
  const retryUrl = requestId && launchUrl(platform, requestId, choice).href
  const progress = useLaunchRetry(async (signal) => {
    const token = location.hash.slice(1)
    if (token) {
      try {
        await api('/auth/launch', 'POST', { token }, signal, quiet)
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
    if (salon && !salon.staff) return router.replace(destination)
    if (token) history.replaceState(null, '', location.pathname + location.search)
    throw new ApiError(401, 'برای ادامه با شماره موبایل و رمز عبور وارد سالن شوید.')
  })

  const temporary = isTemporaryLaunchError(progress.error)
  const login = new URL(destination, 'https://miray.invalid')
  const fallback = loginDestination(login.pathname, login.search) + '&reauth=1'
  return (
    <PanelLoading
      launch
      title={
        progress.error && !progress.waiting ? 'ورود خودکار به سالن کامل نشد' : 'در حال باز کردن پنل سالن شما…'
      }
      waiting={progress.waiting}
      detail={
        progress.error
          ? temporary
            ? 'ارتباط موقتاً قطع شده است. دوباره تلاش می‌کنیم.'
            : 'برای ادامه با شماره موبایل و رمز عبور وارد سالن شوید.'
          : undefined
      }
    >
      {!!progress.error && (
        <>
          {temporary ? (
            <button
              type="button"
              className={s.launchPrimary}
              aria-disabled={progress.running}
              onClick={progress.retry}
            >
              تلاش دوباره
            </button>
          ) : (
            <>
              {retryUrl && (
                <Link className={s.launchSecondary} href={retryUrl}>
                  تلاش دوباره
                </Link>
              )}
              <Link className={s.launchPrimary} href={fallback}>
                ورود به سالن
              </Link>
            </>
          )}
        </>
      )}
    </PanelLoading>
  )
}

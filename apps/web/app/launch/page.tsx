import { redirect } from 'next/navigation'
import { isPlatformHost, platformSuffix, platformWebOrigin, requestHost } from '@/lib/portal'
import { planChoice } from '@/lib/salon-routes'
import { LaunchSalon } from './LaunchSalon'
import { PlatformLaunch } from './PlatformLaunch'

export const metadata = { title: 'راه‌اندازی سالن', referrer: 'no-referrer' }

export default async function Launch({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [host, incoming] = await Promise.all([requestHost(), searchParams])
  const params = new URLSearchParams()
  for (const key of ['request', 'plan', 'months', 'renewals']) {
    if (typeof incoming[key] === 'string') params.set(key, incoming[key])
  }
  const candidate = params.get('request')
  const requestId =
    candidate && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(candidate) ? candidate : null
  const choice = planChoice(params)
  const renewals = Math.min(2, Math.max(0, Number(params.get('renewals')) || 0))
  if (isPlatformHost(host)) {
    if (!requestId) redirect('/register')
    return <PlatformLaunch requestId={requestId} choice={choice} renewals={renewals} />
  }
  const platform = new URL(platformWebOrigin(host))
  // Recovery has to return to the platform host that holds the setup cookie.
  const source = incoming.source
  if (
    typeof source === 'string' &&
    isPlatformHost(source) &&
    platformSuffix(source) === platform.hostname &&
    (source === '[::1]' || /^[a-z0-9.-]+$/.test(source))
  )
    platform.hostname = source
  return <LaunchSalon platform={platform.origin} requestId={requestId} choice={choice} renewals={renewals} />
}

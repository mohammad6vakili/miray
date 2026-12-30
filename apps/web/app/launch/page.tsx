import { redirect } from 'next/navigation'
import { requestHost, requestPortal } from '@/lib/portal'
import { LaunchSalon } from './LaunchSalon'

export const metadata = { title: 'راه‌اندازی سالن', referrer: 'no-referrer' }

export default async function Launch() {
  if (!(await requestPortal(await requestHost()))) redirect('/register')
  return <LaunchSalon />
}

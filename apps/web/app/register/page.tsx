import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { salonSetupCookie } from '@/lib/api'
import { SignIn } from '@/components/SignIn'
import { requestHost, requestPortal } from '@/lib/portal'

export const metadata = { title: 'ساخت سالن' }

export default async function Register({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  if (await requestPortal(await requestHost())) redirect('/login?as=customer')
  const reset = (await searchParams).reset === '1'
  return (
    <SignIn register reset={reset} hasSessionCookie={!reset && (await cookies()).has(salonSetupCookie)} />
  )
}

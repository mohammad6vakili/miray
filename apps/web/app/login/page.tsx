import { cookies } from 'next/headers'
import { SignIn } from '@/components/SignIn'
export const metadata = { title: 'ورود یا ثبت‌نام' }
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string; reset?: string }>
}) {
  const query = await searchParams
  const invite = query.invite === 'staff'
  const reset = query.reset === '1'
  return (
    <SignIn
      key={reset ? 'reset' : 'login'}
      invite={invite}
      reset={reset}
      hasSessionCookie={!invite && !reset && (await cookies()).has('miray_session')}
    />
  )
}

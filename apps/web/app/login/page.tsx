import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { SignIn } from '@/components/SignIn'
import { requestHost, requestPortal } from '@/lib/portal'

export const metadata = { title: 'ورود' }

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string; reset?: string; as?: string; reauth?: string }>
}) {
  const [query, portal] = await Promise.all([searchParams, requestHost().then(requestPortal)])
  const invite = !!portal && query.invite === 'staff'
  const customer = !!portal && query.as === 'customer'
  if (customer && portal.suspended) redirect('/')
  const reset = query.reset === '1'
  return (
    <SignIn
      key={reset ? 'reset' : customer ? 'customer' : 'login'}
      invite={invite}
      portal={portal}
      customer={customer}
      reset={reset}
      hasSessionCookie={!invite && !reset && query.reauth !== '1' && (await cookies()).has('miray_session')}
    />
  )
}

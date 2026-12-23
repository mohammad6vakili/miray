import { cookies } from 'next/headers'
import { SignIn } from '@/components/SignIn'
export const metadata = { title: 'ورود' }
export default async function Login({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  const invite = (await searchParams).invite === 'staff'
  return <SignIn invite={invite} hasSessionCookie={!invite && (await cookies()).has('miray_session')} />
}

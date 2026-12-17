import { cookies } from 'next/headers'
import { SignIn } from '@/components/SignIn'
export const metadata = { title: 'ورود' }
export default async function Login() {
  return <SignIn hasSessionCookie={(await cookies()).has('miray_session')} />
}

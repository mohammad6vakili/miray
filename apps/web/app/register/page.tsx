import { cookies } from 'next/headers'
import { SignIn } from '@/components/SignIn'
export const metadata = { title: 'ورود یا ثبت‌نام' }
export default async function Register() {
  return <SignIn register hasSessionCookie={(await cookies()).has('miray_session')} />
}

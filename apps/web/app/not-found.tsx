import Link from 'next/link'
import { Brand } from '@/components/Brand'
import { isPlatformHost, platformWebOrigin, requestHost } from '@/lib/portal'

export default async function Missing() {
  const host = await requestHost()
  const home = isPlatformHost(host) ? '/' : platformWebOrigin(host)
  return (
    <main style={{ textAlign: 'center', padding: '16vh 20px' }}>
      <Brand />
      <h1 style={{ fontSize: 23, margin: '24px auto 12px' }}>این صفحه پیدا نشد</h1>
      <Link style={{ color: 'var(--primary)' }} href={home}>
        بازگشت به وب‌سایت میرای
      </Link>
    </main>
  )
}

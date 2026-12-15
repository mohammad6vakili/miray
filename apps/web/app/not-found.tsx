import Link from 'next/link'
import { Brand } from '@/components/Brand'
export default function Missing() {
  return (
    <main style={{ textAlign: 'center', padding: '18vh 24px' }}>
      <Brand />
      <h1 style={{ fontSize: 26, margin: '32px auto 16px' }}>این صفحه پیدا نشد</h1>
      <Link style={{ color: 'var(--primary)' }} href="/">
        بازگشت به صفحهٔ اصلی
      </Link>
    </main>
  )
}

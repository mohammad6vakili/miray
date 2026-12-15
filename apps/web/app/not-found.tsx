import Link from 'next/link'
import { Brand } from '@/components/Brand'
export default function Missing() {
  return (
    <main style={{ textAlign: 'center', padding: '16vh 20px' }}>
      <Brand />
      <h1 style={{ fontSize: 23, margin: '24px auto 12px' }}>این صفحه پیدا نشد</h1>
      <Link style={{ color: 'var(--primary)' }} href="/">
        بازگشت به صفحهٔ اصلی
      </Link>
    </main>
  )
}

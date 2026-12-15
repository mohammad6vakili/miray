import { cookies } from 'next/headers'
import { Brand } from '@/components/Brand'
import { Header } from '@/components/Header'
import Link from 'next/link'
import './site.css'

export default async function Site({ children }: { children: React.ReactNode }) {
  const signedIn = (await cookies()).has('miray_session')
  return (
    <div className="site">
      <Header signedIn={signedIn} />
      <main>{children}</main>
      <footer>
        <div className="wide footerGrid">
          <div>
            <Link href="/">
              <Brand />
            </Link>
            <p>برای ساده‌تر شدن کارهای روزانهٔ سالن‌های زیبایی</p>
          </div>
          <div>
            <strong>محصول</strong>
            <Link href="/features">امکانات میرای</Link>
            <Link href="/pricing">تعرفه‌ها</Link>
            <Link href="/demo">درخواست دمو</Link>
          </div>
          <div>
            <strong>آشنایی با میرای</strong>
            <Link href="/about">درباره ما</Link>
            <Link href="/contact">تماس با ما</Link>
            <Link href="/blog">وبلاگ</Link>
          </div>
          <div>
            <strong>راهنما</strong>
            <Link href="/docs">راهنمای استفاده</Link>
            <Link href="/dashboard">حساب کاربری</Link>
            <Link href="/dashboard/support">پشتیبانی</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

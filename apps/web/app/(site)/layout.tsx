import { cookies } from 'next/headers'
import { Brand } from '@/components/Brand'
import { Header } from '@/components/Header'
import { Reveal } from '@/components/Reveal'
import Link from 'next/link'
import { ArrowUp } from 'lucide-react'
import './site.css'

export default async function Site({ children }: { children: React.ReactNode }) {
  const signedIn = (await cookies()).has('miray_session')
  return (
    <div className="site" id="top">
      <Header signedIn={signedIn} />
      <main>{children}</main>
      <footer>
        <div className="wide footerGrid">
          <div>
            <Link href="/">
              <Brand />
            </Link>
            <p>برای مدیران، متخصصان و مشتریان سالن‌های زیبایی</p>
          </div>
          <div>
            <strong>محصول</strong>
            <Link href="/#workspace">پنل مدیریت</Link>
            <Link href="/features">امکانات میرای</Link>
            <Link href="/pricing">تعرفه‌ها</Link>
            <Link href="/demo">درخواست دمو</Link>
          </div>
          <div>
            <strong>دربارهٔ میرای</strong>
            <Link href="/about">داستان ما</Link>
            <Link href="/contact">تماس با ما</Link>
            <Link href="/blog">مجلهٔ میرای</Link>
          </div>
          <div>
            <strong>راهنما و پشتیبانی</strong>
            <Link href="/docs">راهنمای استفاده</Link>
            <Link href="/dashboard">حساب کاربری</Link>
            <Link href="/dashboard/support">پشتیبانی سالن</Link>
            <Link href="/#questions">پرسش‌های متداول</Link>
          </div>
        </div>
        <div className="wide footerLine">
          <p>تمام حقوق این وب‌سایت برای میرای محفوظ است.</p>
          <a href="#top">
            بازگشت به بالا <ArrowUp size={15} />
          </a>
        </div>
      </footer>
      <Reveal />
    </div>
  )
}

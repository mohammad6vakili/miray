import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, CalendarDays, CalendarCheck, Check, TrendingUp } from 'lucide-react'
import { FAQ, Pricing, Start } from '@/components/Sections'
import { FeaturePreview } from '@/components/FeaturePreview'

function Portrait() {
  return (
    <div className="portrait" role="img" aria-label="مدیر سالن با تبلت و نمونهٔ نمایشی آمار نوبت و درآمد سالن">
      <img fetchPriority="high" src="/stylist.jpg" alt="" width={1254} height={1254} />
      <svg
        className="rays"
        viewBox="0 0 82 78"
        fill="none"
        stroke="currentColor"
        strokeWidth="5.6"
        strokeLinecap="round"
      >
        <path d="M10 48q12-18 18-37M27 60Q46 42 64 33M41 72q17-5 32-5" />
      </svg>
      <div className="float trend">
        <div>
          <b>درآمد این هفته</b>
          <TrendingUp size={19} color="#10956e" />
        </div>
        <strong>
          ۲۴٬۸۰۰٬۰۰۰ <small>تومان</small>
        </strong>
        <svg viewBox="0 0 160 41" preserveAspectRatio="none">
          <defs>
            <linearGradient id="fade" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#eb0079" stopOpacity=".19" />
              <stop offset="1" stopColor="#eb0079" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M2 35C20 35 15 20 29 24S45 32 57 18S70 15 82 20S102 5 111 10S129 28 157 4V41H2Z"
            fill="url(#fade)"
          />
          <path
            d="M2 35C20 35 15 20 29 24S45 32 57 18S70 15 82 20S102 5 111 10S129 28 157 4"
            stroke="#eb0079"
            strokeWidth="2.6"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      </div>
      <div className="float visit">
        <span>
          <CalendarCheck size={25} />
        </span>
        <div>
          <b>نوبت جدید</b>
          <small>رنگ مو • امروز، ساعت ۱۶:۳۰</small>
        </div>
        <i>
          <Check strokeWidth={3} size={14} />
        </i>
      </div>
    </div>
  )
}
export default async function Home() {
  const host = (await headers()).get('host')?.toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')
  const base = process.env.MIRAY_ROOT_DOMAIN?.toLowerCase() || 'getmiray.ir'
  if (
    host &&
    ![
      'localhost',
      'www.localhost',
      '127.0.0.1',
      '[::1]',
      'getmiray.ir',
      'www.getmiray.ir',
      base,
      'www.' + base,
    ].includes(host)
  )
    redirect('/dashboard')
  return (
    <>
      <section className="hero">
        <div className="wide heroGrid">
          <div className="pitch">
            <h1>
              مدیریت سالن زیبایی
              <br />
              <span>
                ساده‌تر از همیشه
                <svg viewBox="0 0 300 23" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M3 18C66 2 217 -7 297 11C220 5 99 9 3 22Z" fill="#ff86b9" />
                </svg>
              </span>
            </h1>
            <p>
              میرای برای مدیریت نوبت‌ها، مشتریان، کارکنان و امور مالی سالن شما طراحی شده است. همین امروز
              سالن‌تان را بسازید.
            </p>
            <div className="heroActions">
              <Link href="/register" className="btn">
                شروع رایگان <ArrowLeft size={21} />
              </Link>
              <Link href="/demo" className="btn outline">
                <CalendarDays size={20} />
                درخواست دمو
              </Link>
            </div>
          </div>
          <Portrait />
        </div>
      </section>
      <FeaturePreview />
      <section className="wide block centered">
        <h2>اشتراک مناسب سالن شما</h2>
        <Pricing />
      </section>
      <FAQ />
      <Start />
    </>
  )
}

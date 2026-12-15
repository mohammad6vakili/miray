import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Video } from 'lucide-react'
import { Pricing, FAQ, Start, Magazine } from '@/components/Sections'
import { SalonShowcase } from '@/components/SalonShowcase'
import { Workspace } from '@/components/Workspace'
import { FeaturePreview } from '@/components/FeaturePreview'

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
        <div className="pitch">
          <h1>
            مدیریت سالن زیبایی، <span>ساده‌تر از همیشه</span>
          </h1>
          <p>میرای، همراه شما برای مدیریت نوبت‌ها، تیم سالن و ارتباط با مشتریان</p>
          <div className="heroActions">
            <Link href="/register" className="btn">
              شروع رایگان
              <ArrowLeft size={19} />
            </Link>
            <Link href="/demo" className="btn outline">
              <Video size={20} />
              درخواست دمو
            </Link>
          </div>
        </div>
        <SalonShowcase />
      </section>
      <Workspace />
      <FeaturePreview />
      <section className="wide block" data-reveal>
        <div className="heading">
          <span className="eyebrow">تعرفه‌ها</span>
          <h2>اشتراک مناسب سالن شما</h2>
          <p>از یک تیم کوچک تا چند شعبه، متناسب با اندازهٔ سالن‌تان انتخاب کنید.</p>
        </div>
        <Pricing />
      </section>
      <section className="wide block" data-reveal>
        <div className="rowHeading">
          <h2>از مجلهٔ میرای</h2>
          <Link className="more" href="/blog">
            همهٔ مطالب
            <ArrowLeft size={17} />
          </Link>
        </div>
        <Magazine />
      </section>
      <FAQ />
      <Start />
    </>
  )
}

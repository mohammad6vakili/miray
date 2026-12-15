import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, PhoneCall } from 'lucide-react'
import { Pricing, FAQ, Magazine } from '@/components/Sections'
import { SalonShowcase } from '@/components/SalonShowcase'
import { Strands } from '@/components/Strands'
import { Roles } from '@/components/Roles'
import { CallPreview } from '@/components/CallPreview'
import { Toolkit } from '@/components/Toolkit'
import { PlanGuide } from '@/components/PlanGuide'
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
        <Strands className="heroStrands" />
        <div className="pitch">
          <Link className="news" href="#free-resources">
            <span>تازه</span>ابزارهای رایگان برای تیم سالن
            <ArrowLeft size={15} />
          </Link>
          <h1>
            مدیریت سالن زیبایی، <span>ساده‌تر از همیشه</span>
          </h1>
          <p>میرآی، همراه شما برای مدیریت نوبت‌ها، تیم سالن و ارتباط با مشتریان</p>
          <div className="heroActions">
            <Link href="/register" className="btn">
              شروع رایگان
              <ArrowLeft size={19} />
            </Link>
            <Link href="/consultation" className="btn outline">
              <PhoneCall size={20} />
              درخواست مشاوره
            </Link>
          </div>
        </div>
        <SalonShowcase />
      </section>
      <Roles />
      <Workspace />
      <FeaturePreview />
      <CallPreview />
      <section className="wide block" data-reveal>
        <div className="heading">
          <span className="eyebrow">تعرفه‌ها</span>
          <h2>اشتراک مناسب سالن شما</h2>
          <p>از یک تیم کوچک تا چند شعبه، متناسب با اندازهٔ سالن‌تان انتخاب کنید.</p>
        </div>
        <PlanGuide />
        <Pricing />
      </section>
      <Toolkit />
      <section className="wide block" data-reveal>
        <div className="rowHeading">
          <h2>از مجلهٔ میرآی</h2>
          <Link className="more" href="/blog">
            همهٔ مطالب
            <ArrowLeft size={17} />
          </Link>
        </div>
        <Magazine />
      </section>
      <FAQ />
    </>
  )
}

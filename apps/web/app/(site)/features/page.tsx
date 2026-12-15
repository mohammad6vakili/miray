import { features } from '@/lib/content'
import { Workspace } from '@/components/Workspace'
import { Intro } from '@/components/Sections'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
export const metadata = { title: 'امکانات' }
export default function Page() {
  return (
    <>
      <section className="wide">
        <Intro title="امکانات میرآی">با پنل مدیریت سالن شروع کنید و ببینید چه ابزارهایی در راه‌اند.</Intro>
      </section>
      <Workspace />
      <section className="wide">
        <div className="heading">
          <span className="eyebrow">در حال ساخت</span>
          <h2>ابزارهای آیندهٔ سالن شما</h2>
          <p>هر ابزار را انتخاب کنید تا کاربردش را در یک روز کاری ببینید.</p>
        </div>
        <div className="featureGrid">
          {features.map((f) => (
            <Link href={'/features/' + f.id} key={f.id}>
              <span className="symbol" style={{ background: f.bg, color: f.color }}>
                <f.icon />
              </span>
              <h2>
                {f.title}
                <ArrowLeft size={20} />
              </h2>
              <p>{f.text}</p>
            </Link>
          ))}
        </div>
      </section>
    </>
  )
}

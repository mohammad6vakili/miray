import { features } from '@/lib/content'
import { Workspace } from '@/components/Workspace'
import { Intro } from '@/components/Sections'
import { FeatureCard } from '@/components/FeatureCard'

export const metadata = { title: 'امکانات' }
export default function Page() {
  return (
    <>
      <section className="wide">
        <Intro title="امکانات میرای">با پنل مدیریت سالن شروع کنید و ببینید چه ابزارهایی در راه‌اند.</Intro>
      </section>
      <Workspace />
      <section className="wide">
        <div className="heading">
          <span className="eyebrow">در حال ساخت</span>
          <h2>ابزارهای آیندهٔ سالن شما</h2>
          <p>هر ابزار را انتخاب کنید تا کاربردش را در یک روز کاری ببینید.</p>
        </div>
        <div className="featureGrid" data-cards>
          {features.map((f) => (
            <FeatureCard key={f.id} feature={f} heading="h2" />
          ))}
        </div>
      </section>
    </>
  )
}

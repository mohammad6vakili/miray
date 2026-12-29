import { Pricing } from '@/components/Pricing'
import { FAQ } from '@/components/Sections'
import { periods } from '@/lib/api'
import { pricingFaqs } from '@/lib/content'
import s from '@/components/Pricing.module.css'

export const metadata = {
  title: 'تعرفه‌ها و مقایسهٔ پلن‌ها',
  description:
    'اشتراک‌های پایه، حرفه‌ای و بی‌نهایت میرای را از نظر قیمت، ظرفیت و امکانات مقایسه کنید و پلن مناسب سالن خود را پیدا کنید.',
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ months?: string | string[] }>
}) {
  const { months } = await searchParams
  const selected = periods.find((period) => String(period) === months)
  return (
    <>
      <section className={s.backdrop}>
        <div className="wide">
          <div className={s.hero} data-intro>
            <span className="eyebrow">تعرفه‌های میرای</span>
            <h1>پلن مناسب سالن‌تان را انتخاب کنید</h1>
            <p>ساخت حساب رایگان است. همهٔ شعبه‌های سالن از یک اشتراک استفاده می‌کنند. تمدید خودکار نیست.</p>
          </div>
          <Pricing key={selected} initialMonths={selected} />
        </div>
      </section>
      <FAQ questions={pricingFaqs} />
    </>
  )
}

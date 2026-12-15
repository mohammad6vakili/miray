import Link from 'next/link'
import { Check, Plus, ArrowLeft } from 'lucide-react'
import { faqs } from '@/lib/content'
import { plans, formatNumber } from '@/lib/api'

export function Pricing() {
  return (
    <>
      <div className="priceGrid">
        {plans.map((plan) => (
          <article className={'price ' + plan.id} key={plan.id}>
            <h3>{plan.name}</h3>
            <p>
              {plan.id === 'base'
                ? 'برای سالن‌های کوچک'
                : plan.id === 'pro'
                  ? 'برای تیم‌های در حال رشد'
                  : 'برای مجموعه‌های بزرگ'}
            </p>
            <div className="cost">
              {formatNumber(plan.price)} <span>تومان در ماه</span>
            </div>
            <Link
              className={'btn ' + (plan.id !== 'pro' ? 'outline' : '')}
              href={'/register?plan=' + plan.id}
            >
              انتخاب {plan.name}
              <ArrowLeft size={18} />
            </Link>
            <ul>
              <li>
                <Check />
                {plan.providers ? 'تا ' + formatNumber(plan.providers) + ' خدمت‌دهنده' : 'خدمت‌دهندهٔ نامحدود'}
              </li>
              <li>
                <Check />
                {plan.branches ? formatNumber(plan.branches) + ' شعبه' : 'شعبه‌های نامحدود'}
              </li>
              <li>
                <Check />
                آدرس اختصاصی در میرای
              </li>
              {plan.id !== 'base' && (
                <li>
                  <Check />
                  اتصال دامنهٔ شخصی
                </li>
              )}
              <li>
                <Check />
                پشتیبانی از داخل پنل
              </li>
            </ul>
          </article>
        ))}
      </div>
      <p className="explain">
        پرداخت فعلاً آزمایشی است. تعداد شعبه و خدمت‌دهنده، ظرفیت هر پلن پس از عرضهٔ ابزارهای مدیریت سالن است.
      </p>
    </>
  )
}
export function FAQ() {
  return (
    <section className="faq block wide">
      <h2>پرسش‌های متداول</h2>
      <div>
        {faqs.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <Plus size={22} />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
export function Intro({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="intro">
      <h1>{title}</h1>
      <p>{children}</p>
    </div>
  )
}
export function Start() {
  return (
    <div className="start wide">
      <div>
        <h2>با میرای آشنا شوید</h2>
        <p>در یک جلسهٔ کوتاه، پنل سالن را با هم ببینیم.</p>
      </div>
      <Link href="/demo" className="btn">
        درخواست دمو <ArrowLeft size={19} />
      </Link>
    </div>
  )
}

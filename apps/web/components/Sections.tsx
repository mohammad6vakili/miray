import Link from 'next/link'
import { Check, Plus, ArrowLeft } from 'lucide-react'
import { articles } from '@/lib/articles'
import { faqs } from '@/lib/content'
import { teamContact } from '@/lib/navigation'
import { plans, formatNumber } from '@/lib/api'

export function Pricing() {
  return (
    <>
      <div className="priceGrid" data-cards>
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
                مشاهدهٔ سوابق اشتراک
              </li>
            </ul>
          </article>
        ))}
      </div>
      <p className="explain">تعداد شعبه و خدمت‌دهنده، ظرفیت هر پلن پس از عرضهٔ ابزارهای مدیریت سالن است.</p>
    </>
  )
}
export function FAQ() {
  return (
    <section className="faq block wide" id="questions">
      <div data-reveal>
        <h2>پرسش‌های متداول</h2>
        <p>پاسخ سؤال‌تان را پیدا نکردید؟</p>
        <Link className="more" href={teamContact.href}>
          {teamContact.title} <ArrowLeft size={17} />
        </Link>
      </div>
      <div>
        {faqs.map(([q, a]) => (
          <details key={q} data-reveal>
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
export function Magazine() {
  return (
    <div className="magazine" data-cards>
      {articles.map((post) => (
        <Link key={post.slug} href={'/blog/' + post.slug}>
          <div className="story">
            <img src={post.image} loading="lazy" alt="" className="coverPhoto" />
          </div>
          <span>{post.topic}</span>
          <h3>{post.title}</h3>
          <p>{post.intro}</p>
          <span className="more">
            خواندن مطلب <ArrowLeft size={16} />
          </span>
        </Link>
      ))}
    </div>
  )
}

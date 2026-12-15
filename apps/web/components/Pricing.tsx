'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowDown, ArrowLeft, Check, Minus } from 'lucide-react'
import {
  featureCatalog,
  formatNumber,
  includesFeature,
  periods,
  plans,
  planTotal,
  smsUnitPrice,
  type Period,
  type Plan,
} from '@/lib/api'
import { PlanGuide } from './PlanGuide'
import { SalonActions } from './SiteSession'
import s from './Pricing.module.css'

const descriptions = {
  base: { photo: 'manager', text: 'برای تیم‌های کوچک' },
  pro: { photo: 'staff', text: 'برای سالن‌های در حال رشد' },
  infinite: { photo: 'studio-menu', text: 'برای مجموعه‌های بزرگ' },
}

function choose(plan: Plan, months: Period) {
  return '/register?plan=' + plan + '&months=' + months
}

function PlanCard({
  plan,
  previous,
  months,
  compact,
}: {
  plan: (typeof plans)[number]
  previous?: string
  months: Period
  compact: boolean
}) {
  const Heading = compact ? 'h3' : 'h2'
  const { photo, text } = descriptions[plan.id]
  const additions = featureCatalog.filter((item) => item.minimum === plan.id)
  const highlights = [
    previous ? 'همهٔ امکانات ' + previous : 'مدیریت و سوابق اشتراک',
    ...additions.filter((f) => f.available).map((f) => f.title),
    formatNumber(plan.smsPerMonth) + ' پیامک رایگان در ماه',
  ]
  const future = additions.filter((f) => !f.available).slice(0, 2)
  return (
    <article className={s.card} data-plan={plan.id}>
      <div className={s.title}>
        <div>
          <Heading>{plan.name}</Heading>
          <p>{text}</p>
        </div>
        <img src={'/photos/' + photo + '.webp'} width={72} height={64} alt="" loading="lazy" />
      </div>
      <div className={s.price}>
        <div key={months}>
          <strong>{formatNumber(planTotal(plan.id, months))}</strong> تومان
        </div>
        <p>
          {months === 1
            ? 'برای یک ماه'
            : 'برای ' + formatNumber(months) + ' ماه، ماهی ' + formatNumber(plan.price) + ' تومان'}
        </p>
      </div>
      <SalonActions>
        <Link className={'btn ' + (plan.id === 'pro' ? '' : 'outline')} href={choose(plan.id, months)}>
          انتخاب {plan.name}
          <ArrowLeft size={18} aria-hidden />
        </Link>
      </SalonActions>
      <ul>
        {highlights.map((item) => (
          <li key={item}>
            <Check size={16} aria-hidden />
            {item}
          </li>
        ))}
      </ul>
      <div className={s.future}>
        <strong>پس از عرضهٔ ابزارهای سالن</strong>
        <p>
          {plan.providers === null && plan.branches === null ? (
            'خدمت‌دهنده و شعبهٔ نامحدود'
          ) : (
            <>
              {plan.providers ? 'تا ' + formatNumber(plan.providers) + ' خدمت‌دهنده' : 'خدمت‌دهندهٔ نامحدود'}
              {' و '}
              {plan.branches ? formatNumber(plan.branches) + ' شعبه' : 'شعبهٔ نامحدود'}
            </>
          )}
        </p>
        {!compact && future.length > 0 && <p>{future.map((item) => item.title).join('، ')}</p>}
      </div>
    </article>
  )
}

const groups = [true, false].flatMap((available) => {
  const entries = featureCatalog.filter((item) => item.available === available)
  return Array.from(new Set(entries.map((item) => item.group)), (group) => ({
    group,
    available,
    items: entries.filter((item) => item.group === group),
  }))
})

function GroupHeading({ title, note }: { title: string; note: string }) {
  return (
    <tr>
      <th colSpan={plans.length + 1} scope="rowgroup">
        {title} <span>{note}</span>
      </th>
    </tr>
  )
}

function Comparison({ months }: { months: Period }) {
  const [different, setDifferent] = useState(false)
  return (
    <section className={s.compare} id="compare">
      <div className={s.comparisonHeading}>
        <h2 id="compare-title">مقایسهٔ امکانات پلن‌ها</h2>
        <button
          className={s.filter}
          type="button"
          role="switch"
          aria-checked={different}
          onClick={() => setDifferent(!different)}
        >
          <span aria-hidden /> فقط تفاوت‌ها
        </button>
      </div>
      <table aria-labelledby="compare-title">
        <thead>
          <tr>
            <th scope="col">امکانات</th>
            {plans.map((plan) => (
              <th scope="col" key={plan.id}>
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <GroupHeading title="پیامک" note="برای هر سالن" />
          <tr>
            <th scope="row">پیامک رایگان در ماه</th>
            {plans.map((plan) => (
              <td key={plan.id}>{formatNumber(plan.smsPerMonth)}</td>
            ))}
          </tr>
          {!different && (
            <tr>
              <th scope="row">هر پیامک اضافه (تومان)</th>
              {plans.map((plan) => (
                <td key={plan.id}>{formatNumber(smsUnitPrice)}</td>
              ))}
            </tr>
          )}
        </tbody>
        {groups.map(({ group, available, items }) => {
          const features = different ? items.filter((item) => item.minimum !== plans[0].id) : items
          if (!features.length) return null
          return (
            <tbody key={group + available}>
              <GroupHeading title={group} note={available ? 'فعال' : 'در راه'} />
              {features.map((feature) => (
                <tr key={feature.id}>
                  <th scope="row">{feature.title}</th>
                  {plans.map((plan) => (
                    <td key={plan.id}>
                      {includesFeature(plan.id, feature.id) ? (
                        <Check
                          className={s.included}
                          size={18}
                          role="img"
                          aria-label={feature.available ? 'دارد' : 'پس از عرضه دارد'}
                        />
                      ) : (
                        <Minus size={15} role="img" aria-label="ندارد" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          )
        })}
        <tbody>
          <GroupHeading title="ظرفیت هر سالن" note="پس از عرضه" />
          {(['providers', 'branches'] as const).map((key) => (
            <tr key={key}>
              <th scope="row">{key === 'providers' ? 'خدمت‌دهنده' : 'شعبه'}</th>
              {plans.map((plan) => (
                <td key={plan.id}>{plan[key] == null ? 'نامحدود' : formatNumber(plan[key])}</td>
              ))}
            </tr>
          ))}
        </tbody>
        <SalonActions>
          <tfoot>
            <tr>
              <th scope="row">اشتراک {formatNumber(months)} ماهه</th>
              {plans.map((plan) => (
                <td key={plan.id}>
                  <Link
                    href={choose(plan.id, months)}
                    aria-label={'انتخاب ' + plan.name + ' برای ' + formatNumber(months) + ' ماه'}
                  >
                    انتخاب
                  </Link>
                </td>
              ))}
            </tr>
          </tfoot>
        </SalonActions>
      </table>
    </section>
  )
}

export function Pricing({
  compact = false,
  initialMonths = 1,
}: {
  compact?: boolean
  initialMonths?: Period
}) {
  const [months, setMonths] = useState<Period>(initialMonths)
  function changePeriod(period: Period) {
    setMonths(period)
    if (compact) return
    const url = new URL(window.location.href)
    url.searchParams.set('months', String(period))
    window.history.replaceState(null, '', url)
  }
  return (
    <>
      <div className={s.periods} role="group" aria-label="مدت اشتراک">
        {periods.map((period) => (
          <button
            key={period}
            type="button"
            aria-pressed={months === period}
            onClick={() => changePeriod(period)}
          >
            {formatNumber(period)} ماه
          </button>
        ))}
      </div>
      <div className={s.grid} data-cards>
        {plans.map((plan, index) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            previous={plans[index - 1]?.name}
            months={months}
            compact={compact}
          />
        ))}
      </div>
      <p className={s.smsNote}>
        هر پیامک اضافه <strong>{formatNumber(smsUnitPrice)} تومان</strong> هزینه دارد. شارژ پیامک جدا از
        اشتراک است و تاریخ انقضا ندارد.
      </p>
      <div className={s.links}>
        <Link href={compact ? '/pricing?months=' + months + '#compare' : '#compare'} className="more">
          مقایسهٔ همهٔ امکانات
          {compact ? <ArrowLeft size={17} aria-hidden /> : <ArrowDown size={17} aria-hidden />}
        </Link>
      </div>
      <PlanGuide months={months} />
      {!compact && <Comparison months={months} />}
    </>
  )
}

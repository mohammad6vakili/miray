'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft, Check, ChevronDown } from 'lucide-react'
import { PhotoThumb } from './PhotoThumb'
import { Select } from './Controls'
import { Accordion } from './Accordion'
import { SalonActions, usePlanLink } from './SiteSession'
import {
  featureCatalog,
  formatNumber,
  plans,
  planTotal,
  recommendPlan,
  type Period,
  type FeatureId,
} from '@/lib/api'
import s from './Pricing.module.css'

function capacityOptions(key: 'providers' | 'branches', unit: string) {
  return plans.map((plan, index) => {
    const previous = plans[index - 1]?.[key] ?? 0
    const low = formatNumber(previous + 1)
    const high = plan[key]
    const range =
      high == null
        ? 'بیشتر از ' + formatNumber(previous)
        : high === previous + 1
          ? low
          : low + ' تا ' + formatNumber(high)
    return { value: String(previous + 1), label: range + ' ' + unit }
  })
}

const serviceOptions = capacityOptions('providers', 'نفر')
const branchOptions = capacityOptions('branches', 'شعبه')

export function PlanGuide({ months }: { months: Period }) {
  const choose = usePlanLink()
  const [team, setTeam] = useState('1')
  const [branches, setBranches] = useState('1')
  const [needs, setNeeds] = useState<FeatureId[]>([])
  const recommended = recommendPlan(Number(team), Number(branches), needs)
  const plan = plans.find((item) => item.id === recommended)!

  return (
    <Accordion
      className={s.guide}
      triggerClassName={s.guideTrigger}
      id="guide"
      title={
        <>
          <PhotoThumb name="plans" />
          کدام اشتراک برای سالن من مناسب است؟
          <ChevronDown size={18} aria-hidden />
        </>
      }
    >
      <div className={s.fields}>
        <div>
          تعداد خدمت‌دهندگان
          <Select label="تعداد خدمت‌دهندگان" value={team} options={serviceOptions} onChange={setTeam} />
        </div>
        <div>
          تعداد شعبه‌ها
          <Select label="تعداد شعبه‌ها" value={branches} options={branchOptions} onChange={setBranches} />
        </div>
      </div>
      {[true, false].map((available) => {
        const choices = featureCatalog.filter((f) => f.minimum !== plans[0].id && f.available === available)
        if (!choices.length) return null
        return (
          <fieldset key={String(available)} className={s.needs}>
            <legend>
              {available ? 'کدام امکانات را لازم دارید؟' : 'کدام ابزارهای در راه را برای آینده می‌خواهید؟'}
            </legend>
            <div>
              {choices.map(({ id, title }) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={needs.includes(id)}
                  onClick={() =>
                    setNeeds((items) => (items.includes(id) ? items.filter((x) => x !== id) : [...items, id]))
                  }
                >
                  <Check size={14} aria-hidden />
                  {title}
                </button>
              ))}
            </div>
          </fieldset>
        )
      })}
      <p className={s.guideNote}>
        شعبهٔ اصلی و شعبه‌های غیرفعال را هم حساب کنید. هر خدمت‌دهنده در کل سالن یک بار شمرده می‌شود. کارمندان
        از سهمیهٔ خدمت‌دهندگان کم نمی‌کنند.
      </p>
      <div className={s.result}>
        <div aria-live="polite" aria-atomic="true">
          <strong>پیشنهاد میرای، پلن {plan.name}</strong>
          <span>
            {formatNumber(months)} ماه، {formatNumber(planTotal(plan.id, months))} تومان
          </span>
        </div>
        <SalonActions>
          <Link className="more" href={choose(plan.id, months)}>
            انتخاب {plan.name}
            <ArrowLeft size={17} aria-hidden />
          </Link>
        </SalonActions>
      </div>
    </Accordion>
  )
}

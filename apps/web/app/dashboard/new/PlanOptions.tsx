import { ArrowUpLeft } from 'lucide-react'
import { formatNumber, planTotal, plans, type Period, type Plan } from '@/lib/api'
import { PeriodPicker } from '../subscription/PeriodPicker'
import s from '../dashboard.module.css'
import c from './Onboarding.module.css'

type Props = {
  grant?: boolean
  plan?: Plan
  months: Period
  select: (plan: Plan | undefined) => void
  changePeriod: (months: Period) => void
}

export function PlanOptions({ grant, plan, months, select, changePeriod }: Props) {
  return (
    <div className={c.options}>
      <div className={s.between}>
        <strong>مدت اشتراک</strong>
        <a
          className={s.textAction}
          href={'/pricing?months=' + months + '#compare'}
          target="_blank"
          rel="noopener"
        >
          مقایسهٔ امکانات <ArrowUpLeft size={16} aria-hidden />
        </a>
      </div>
      <PeriodPicker value={months} onChange={changePeriod} />
      <fieldset className={c.plans} aria-label="انتخاب پلن">
        {grant && (
          <label className={c.plan}>
            <input type="radio" name="plan" value="none" checked={!plan} onChange={() => select(undefined)} />
            <span className={c.planName}>فعلاً بدون اشتراک</span>
          </label>
        )}
        {plans.map((tier) => (
          <label key={tier.id} className={c.plan}>
            <input
              type="radio"
              name="plan"
              value={tier.id}
              checked={plan === tier.id}
              onChange={() => select(tier.id)}
            />
            <span className={c.planName}>{tier.name}</span>
            <span className={c.cost}>
              {grant ? (
                formatNumber(months) + ' ماهه'
              ) : (
                <>
                  <b>{formatNumber(planTotal(tier.id, months))}</b> تومان
                </>
              )}
            </span>
            <span className={c.perks}>
              {tier.branches ? formatNumber(tier.branches) + ' شعبه' : 'شعبهٔ نامحدود'}
              <span>·</span>
              {formatNumber(tier.smsPerMonth)} پیامک رایگان در ماه
            </span>
          </label>
        ))}
      </fieldset>
      {grant ? (
        <p className={s.subtle} role="status">
          {plan
            ? 'فعال‌سازی اشتراک به نام شما در سوابق مالی ثبت می‌شود.'
            : 'مالک می‌تواند بعداً از پنل سالن اشتراک بخرد.'}
        </p>
      ) : (
        <div className={c.planSummary}>
          <p className={s.subtle} role="status">
            {plan
              ? 'مبلغ کل ' +
                formatNumber(months) +
                ' ماه، ' +
                formatNumber(planTotal(plan, months)) +
                ' تومان'
              : 'پس از ساخت سالن وارد داشبورد می‌شوید.'}
          </p>
          {plan && (
            <button type="button" className={s.textAction} onClick={() => select(undefined)}>
              لغو انتخاب
            </button>
          )}
        </div>
      )}
    </div>
  )
}

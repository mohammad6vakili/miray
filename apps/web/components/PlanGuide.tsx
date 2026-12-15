'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import { PhotoThumb } from './PhotoThumb'
import { Select } from './Controls'
import { plans, formatNumber } from '@/lib/api'

export function PlanGuide() {
  const [team, setTeam] = useState('1')
  const [branches, setBranches] = useState('1')
  const [domain, setDomain] = useState('no')
  const plan = plans.find(
    (p) =>
      (!p.providers || p.providers >= Number(team)) &&
      (!p.branches || p.branches >= Number(branches)) &&
      (domain === 'no' || p.id !== 'base'),
  )!
  return (
    <details className="guide" id="guide">
      <summary>
        <PhotoThumb name="plans" />
        کدام اشتراک برای سالن من مناسب است؟
        <ChevronDown size={18} />
      </summary>
      <div className="guideFields">
        <div>
          تعداد خدمت‌دهندگان
          <Select
            value={team}
            onChange={setTeam}
            label="تعداد خدمت‌دهندگان"
            options={[
              { value: '1', label: '۱ تا ۵ نفر' },
              { value: '6', label: '۶ تا ۲۰ نفر' },
              { value: '21', label: 'بیشتر از ۲۰ نفر' },
            ]}
          />
        </div>
        <div>
          تعداد شعبه‌ها
          <Select
            value={branches}
            onChange={setBranches}
            label="تعداد شعبه‌ها"
            options={[
              { value: '1', label: 'یک شعبه' },
              { value: '2', label: '۲ یا ۳ شعبه' },
              { value: '4', label: '۴ شعبه یا بیشتر' },
            ]}
          />
        </div>
        <div>
          آدرس سالن
          <Select
            value={domain}
            onChange={setDomain}
            label="آدرس سالن"
            options={[
              { value: 'no', label: 'آدرس رایگان میرای کافی است' },
              { value: 'yes', label: 'دامنهٔ خودم را وصل می‌کنم' },
            ]}
          />
        </div>
      </div>
      <div className="rowHeading">
        <div aria-live="polite">
          <b>پیشنهاد میرای، پلن {plan.name}</b> <span>ماهی {formatNumber(plan.price)} تومان</span>
        </div>
        <Link className="more" href={'/register?plan=' + plan.id}>
          انتخاب {plan.name}
          <ArrowLeft size={17} />
        </Link>
      </div>
    </details>
  )
}

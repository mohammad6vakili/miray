'use client'

import { useState } from 'react'
import { Check, CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
import { formatNumber } from '@/lib/api'

const weekdays = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج']
const reservations = [
  ['پرنیا احمدی', 'کوتاهی مو', '۱۰:۰۰', 'stylist'],
  ['نیلوفر صادقی', 'رنگ و مش', '۱۱:۳۰', 'owner'],
  ['هستی کریمی', 'براشینگ', '۱۳:۱۵', 'hair'],
  ['لیلا مرادی', 'مانیکور', '۱۵:۰۰', 'owner'],
  ['نگار پارسا', 'میکاپ', '۱۶:۳۰', 'stylist'],
  ['نازنین نادری', 'ترمیم ناخن', '۱۷:۰۰', 'hair'],
]
export function SalonShowcase() {
  const [day, setDay] = useState(9)
  const first = day < 7 ? 1 : day >= 21 ? 22 : day >= 14 ? 15 : 8
  const start = (day + 3) % 4
  return (
    <div className="wide panorama" aria-label="پیش‌نمایش تقویم نوبت‌های سالن">
      <img
        src="/salon.webp"
        className="coverPhoto"
        fetchPriority="high"
        width={2060}
        height={763}
        alt="آرایشگر در حال حالت دادن به موهای مشتری در سالن زیبایی"
      />
      <div className="planner">
        <div className="agenda">
          <div className="agendaTitle">
            <span>
              <CalendarDays size={20} />
              برنامهٔ نوبت‌ها
            </span>
            <div>
              <button disabled={day < 7} aria-label="هفتهٔ قبل" onClick={() => setDay(day - 7)}>
                <ChevronRight size={16} />
              </button>
              <span>اردیبهشت</span>
              <button disabled={day >= 21} aria-label="هفتهٔ بعد" onClick={() => setDay(day + 7)}>
                <ChevronLeft size={16} />
              </button>
            </div>
          </div>
          <div className="week">
            {weekdays.map((letter, i) => (
              <button
                key={i}
                aria-label={formatNumber(i + first) + ' اردیبهشت'}
                aria-pressed={i === day % 7}
                onClick={() => setDay(first - 1 + i)}
              >
                {letter}
                <b>{formatNumber(i + first)}</b>
              </button>
            ))}
          </div>
          <div key={day} aria-live="polite" className="dailyList">
            {reservations.slice(start, start + 3).map(([name, service, time, cls]) => (
              <div key={name} className="guest">
                <span aria-hidden="true" className={'avatar ' + cls} />
                <span>
                  <b>{name}</b>
                  <small>{service}</small>
                </span>
                <time>
                  <Clock3 size={14} />
                  {time}
                </time>
              </div>
            ))}
          </div>
        </div>
        <div className="received">
          <span>
            <Check size={17} strokeWidth={2.6} />
          </span>
          نوبت با موفقیت ثبت شد
        </div>
      </div>
    </div>
  )
}

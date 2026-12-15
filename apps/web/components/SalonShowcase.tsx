'use client'

import { useState } from 'react'
import { Check, CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
import { PhotoThumb } from './PhotoThumb'
import { formatNumber } from '@/lib/api'

const weekdays = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج']
const reservations = [
  ['پرنیا احمدی', 'کوتاهی مو', '۱۰:۰۰', 'client'],
  ['نیلوفر صادقی', 'رنگ و مش', '۱۱:۳۰', 'questions'],
  ['هستی کریمی', 'براشینگ', '۱۳:۱۵', 'director'],
  ['لیلا مرادی', 'مانیکور', '۱۵:۰۰', 'messages'],
  ['نگار پارسا', 'میکاپ', '۱۶:۳۰', 'specialist'],
  ['نازنین نادری', 'ترمیم ناخن', '۱۷:۰۰', 'manager'],
]
export function SalonShowcase() {
  const [day, setDay] = useState(9)
  const first = day < 7 ? 1 : day >= 21 ? 22 : day >= 14 ? 15 : 8
  const start = (day + 3) % 4
  return (
    <div className="wide panorama" aria-label="پیش‌نمایش تقویم نوبت‌های سالن">
      <div className="salonPhoto">
        <img
          src="/photos/salon.webp"
          className="coverPhoto"
          fetchPriority="high"
          width={2060}
          height={763}
          alt="آرایشگر در حال حالت دادن به موهای مشتری در سالن زیبایی"
        />
      </div>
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
          <div className="week" style={{ '--day': day % 7 } as React.CSSProperties}>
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
            {reservations.slice(start, start + 3).map(([name, service, time, photo]) => (
              <div key={name} className="guest">
                <PhotoThumb className="avatar" name={photo} />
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

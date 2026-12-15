'use client'
import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  ChartNoAxesCombined,
  CalendarClock,
  CalendarCheck,
  Check,
  Clock3,
  BellRing,
  SwatchBook,
} from 'lucide-react'
import { PhotoThumb } from './PhotoThumb'
import s from './Roles.module.css'

const roles = [
  {
    name: 'مدیر سالن',
    portrait: 'director',
    title: 'در پایان روز چقدر درآمد داشتیم؟',
    text: 'مبلغ خدمات و فروش محصولات را کنار هم ببینید. سهم هر همکار از هر خدمت هم جدا مشخص می‌شود.',
    feature: 'finance',
    action: 'آشنایی با امور مالی',
    sample: Income,
    color: '#f6e1e9',
  },
  {
    name: 'پذیرش',
    portrait: 'receptionist',
    title: 'وقت بعدی چه ساعتی خالی است؟',
    text: 'زمان‌های آزاد را با توجه به مدت خدمت و برنامهٔ متخصص پیدا کنید. اگر مشتری ساعت را تغییر داد، هر دو نفر از زمان تازه باخبر می‌شوند.',
    feature: 'booking',
    action: 'آشنایی با نوبت‌دهی',
    sample: Schedule,
    color: '#e2e8fa',
  },
  {
    name: 'متخصص زیبایی',
    portrait: 'specialist',
    title: 'دفعهٔ قبل چه رنگی استفاده کردیم؟',
    text: 'پیش از شروع کار، سابقهٔ خدمات و یادداشت‌های مشتری را مرور کنید. ترکیب رنگ یا مدل دلخواه او برای مراجعهٔ بعدی هم در پرونده می‌ماند.',
    feature: 'crm',
    action: 'آشنایی با پروندهٔ مشتری',
    sample: History,
    color: '#f6e5d5',
  },
  {
    name: 'مشتری',
    portrait: 'client',
    title: 'چطور زمان دلخواهم را رزرو کنم؟',
    text: 'از روی صفحهٔ سالن، نمونه‌کارها را ببینید و متخصص‌تان را انتخاب کنید. بعد از انتخاب خدمت و ساعت، جزئیات نوبت همیشه در دسترس شماست.',
    feature: 'site',
    action: 'آشنایی با وب‌سایت سالن',
    sample: Booking,
    color: '#dceee7',
  },
]

function Income() {
  return (
    <>
      <div className={s.caption}>
        <ChartNoAxesCombined />
        درآمد امروز <small>پنج‌شنبه</small>
      </div>
      <div className={s.total}>
        ۱۸٬۷۰۰٬۰۰۰ <small>تومان</small>
      </div>
      <div className={s.chart}>
        {['ش', 'ی', 'د', 'س', 'چ', 'پ'].map((day, i) => (
          <div key={day}>
            <i style={{ height: [38, 67, 48, 90, 70, 100][i] + '%', animationDelay: 80 + i * 45 + 'ms' }} />
            {day}
          </div>
        ))}
      </div>
      <div className={s.note}>
        <Check />
        سهم همکاران محاسبه شد
      </div>
    </>
  )
}
function Schedule() {
  return (
    <>
      <div className={s.caption}>
        <CalendarClock />
        تقویم پذیرش <small>امروز</small>
      </div>
      <div className={s.timeline}>
        {['رنگ مو', 'زمان آزاد', 'براشینگ'].map((label, i) => (
          <div key={label}>
            <time>{['۱۳:۰۰', '۱۴:۳۰', '۱۵:۰۰'][i]}</time>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className={s.note}>
        <Clock3 />
        ۳۰ دقیقه وقت خالی
      </div>
    </>
  )
}
function History() {
  return (
    <>
      <div className={s.caption}>
        <PhotoThumb name="client" className="avatar" /> نگار احمدی <small>۴ مراجعه</small>
      </div>
      <div className={s.swatch}>
        <b>آخرین رنگ مو</b>
        <span>بلوطی روشن و قهوه‌ای شکلاتی</span>
        <div>
          <i />
          <i />
          <i />
          <i />
        </div>
      </div>
      <div className={s.note}>
        <SwatchBook />
        ترکیب رنگ ذخیره شد
      </div>
    </>
  )
}
function Booking() {
  return (
    <>
      <div className={s.caption}>
        <CalendarCheck />
        جزئیات نوبت <small>تأیید شد</small>
      </div>
      <div className={s.ticket}>
        <b>کوتاهی و براشینگ</b>
        <span>
          <PhotoThumb name="specialist" />
          مریم شریفی
        </span>
        <span>
          <Clock3 />
          شنبه ۲۲ تیر، ساعت ۱۱
        </span>
      </div>
      <div className={s.note}>
        <BellRing />
        یادآوری، روز قبل از نوبت
      </div>
    </>
  )
}

export function Roles() {
  const [active, setActive] = useState(0)
  const { title, text, feature, action, sample: Sample, color } = roles[active]
  return (
    <section className={'wide ' + s.roles} id="roles">
      <div className="heading">
        <span className="eyebrow">راهکارهای میرای</span>
        <h2>از نگاه شما چه چیزی مهم است؟</h2>
        <p>نقش‌تان را انتخاب کنید و پیش‌نمایش ابزارهای در حال ساخت را ببینید.</p>
      </div>
      <div className={s.rail} role="group" aria-label="نقش شما در سالن" data-reveal>
        {roles.map(({ name, portrait }, i) => (
          <button
            key={name}
            onClick={() => setActive(i)}
            aria-pressed={i === active}
            aria-controls="role-preview"
          >
            <PhotoThumb name={portrait} />
            {name}
          </button>
        ))}
      </div>
      <div
        className={s.frame}
        id="role-preview"
        style={{ '--wash': color } as React.CSSProperties}
        data-reveal
      >
        <div className={s.copy} aria-live="polite">
          <div key={feature}>
            <h3>{title}</h3>
            <p>{text}</p>
            <Link className="more" href={'/features/' + feature}>
              {action}
              <ArrowLeft size={18} />
            </Link>
          </div>
        </div>
        <div className={s.art} aria-hidden data-reveal="custom">
          <div className={s.mock} key={active}>
            <Sample />
          </div>
        </div>
      </div>
    </section>
  )
}

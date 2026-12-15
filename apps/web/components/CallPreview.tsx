'use client'
import { useState } from 'react'
import { ArrowLeft, PhoneCall, AudioLines } from 'lucide-react'
import Link from 'next/link'
import { PhotoThumb } from './PhotoThumb'
import s from './CallPreview.module.css'

const calls = [
  {
    label: 'گرفتن نوبت',
    question: 'برای کوتاهی مو فردا عصر وقت دارید؟',
    answer: 'فردا ساعت چهار و نیم و شش وقت داریم. کدوم ساعت رو براتون رزرو کنم؟',
  },
  {
    label: 'تغییر ساعت',
    question: 'می‌شه نوبت رنگ موی امروز رو دیرتر بیام؟',
    answer: 'برای جابه‌جایی، اول نوبت شما رو پیدا کنیم. با همین شماره وقت گرفتید؟',
  },
  {
    label: 'مشاوره با متخصص',
    question: 'برای انتخاب رنگ مو می‌تونم با متخصص صحبت کنم؟',
    answer: 'بله، شما رو به پذیرش وصل می‌کنم تا با متخصص رنگ مو صحبت کنید.',
  },
]
export function CallPreview() {
  const [active, setActive] = useState(0)
  return (
    <section className={'wide ' + s.preview} id="assistant-preview">
      <div className={s.portrait} data-reveal>
        <img
          className="coverPhoto"
          src="/reception.webp"
          loading="lazy"
          alt="پاسخ به تماس در پذیرش سالن زیبایی"
          width={1536}
          height={1024}
        />
        <div className={s.incoming} aria-hidden data-reveal="custom">
          <span>
            <PhoneCall size={18} />
          </span>
          <b>مکالمه با دستیار میرای</b>
          <div key={active}>
            {[10, 18, 8, 15, 28, 21, 34, 11, 20, 7, 17, 25, 11, 28, 19, 10, 22, 12, 6].map((h, i) => (
              <i key={i} style={{ height: h, animationDelay: i * 24 + 'ms' }} />
            ))}
          </div>
        </div>
      </div>
      <div className={s.copy} data-reveal>
        <span className="eyebrow">پیش‌نمایش منشی هوشمند</span>
        <h2>وقتی تلفن سالن زنگ می‌زند</h2>
        <p>
          اگر پذیرش مشغول باشد، دستیار تلفنی میرای چطور به مشتری پاسخ می‌دهد؟ یک نمونهٔ مکالمه را انتخاب کنید.
        </p>
        <div className={s.topics} role="group" aria-label="موضوع تماس">
          {calls.map(({ label }, i) => (
            <button key={i} aria-pressed={i === active} onClick={() => setActive(i)}>
              {label}
            </button>
          ))}
        </div>
        <div aria-live="polite" className={s.call} data-reveal="custom">
          <div key={active}>
            <div>
              <span>
                <PhotoThumb name="client" />
              </span>
              <p>{calls[active].question}</p>
            </div>
            <div>
              <span>
                <AudioLines size={18} />
              </span>
              <p>{calls[active].answer}</p>
            </div>
          </div>
        </div>
        <Link href="/features/assistant" className="more">
          بیشتر دربارهٔ منشی هوشمند <ArrowLeft size={17} />
        </Link>
      </div>
    </section>
  )
}

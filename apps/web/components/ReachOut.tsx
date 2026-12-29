'use client'

import { Input, Textarea } from '@/components/Inputs'
import { PhotoThumb } from '@/components/PhotoThumb'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpLeft, Check, Clock3, Sunrise, Sun, Sunset } from 'lucide-react'
import Link from 'next/link'
import { api, dismissToast, englishDigits, persianDigits } from '@/lib/api'
import { teamContact } from '@/lib/navigation'
import { FieldError, validation } from '@/components/Controls'
import s from './ReachOut.module.css'

const times = [
  { title: 'هر زمان', range: 'ساعت کاری', value: 'هر زمان در ساعت کاری', icon: Clock3 },
  { title: 'صبح', range: '۹ تا ۱۲', value: 'صبح، ۹ تا ۱۲', icon: Sunrise },
  { title: 'ظهر', range: '۱۲ تا ۱۵', value: 'ظهر، ۱۲ تا ۱۵', icon: Sun },
  { title: 'عصر', range: '۱۵ تا ۱۸', value: 'عصر، ۱۵ تا ۱۸', icon: Sunset },
]

function Information({ consultation, done }: { consultation: boolean; done: boolean }) {
  if (consultation)
    return (
      <div className={s.topics}>
        <h2>چه سؤال‌هایی می‌توانید بپرسید؟</h2>
        <ul>
          <li>
            <PhotoThumb name="plans" />
            با این تعداد شعبه و همکار، کدام اشتراک مناسب من است؟
          </li>
          <li>
            <PhotoThumb name="manager" />
            برای راه‌اندازی پنل سالن از کجا شروع کنم؟
          </li>
          <li>
            <PhotoThumb name="domain" />
            چطور دامنهٔ فعلی سالن را به میرای وصل کنم؟
          </li>
        </ul>
      </div>
    )
  return (
    <div className={s.help}>
      <Link href="/consultation">
        <PhotoThumb name="assistant" />
        <span>
          درخواست مشاوره<small>راهنمایی تلفنی برای انتخاب اشتراک</small>
        </span>
        <ArrowUpLeft size={18} aria-hidden />
      </Link>
      {!done && (
        <Link href={teamContact.href + '#contact-form'}>
          <PhotoThumb name="contact" />
          <span>
            {teamContact.title}
            <small>رفتن به فرم ارسال پیام</small>
          </span>
          <ArrowUpLeft size={18} aria-hidden />
        </Link>
      )}
      <Link href="/docs">
        <PhotoThumb name="guide" />
        <span>
          راهنمای میرای<small>از ساخت حساب تا تمدید اشتراک</small>
        </span>
        <ArrowUpLeft size={18} aria-hidden />
      </Link>
    </div>
  )
}

export function ReachOut({ consultation = false }: { consultation?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [done, setDone] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [time, setTime] = useState(times[0].value)
  const [salonName, setSalonName] = useState('')
  const confirmation = useRef<HTMLHeadingElement>(null)
  const errors = {
    name: validation.required(name, 'نام و نام خانوادگی', 2),
    phone: validation.phone(phone),
    message: consultation ? '' : validation.required(message, 'متن پیام'),
  }

  useEffect(() => {
    if (!done) return
    confirmation.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [done])

  function validity(key: keyof typeof errors) {
    const invalid = attempted && !!errors[key]
    return {
      'aria-invalid': invalid,
      'aria-describedby': invalid ? key + '-error' : undefined,
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (attempted) dismissToast()
    setAttempted(true)
    const first = Object.keys(errors).find((key) => errors[key as keyof typeof errors])
    if (first) {
      const field = event.currentTarget.querySelector<HTMLElement>('#' + first)
      field?.focus({ preventScroll: true })
      // Error messages change the form height. Scroll after layout so the first
      // invalid field and its message stay together below the sticky header.
      requestAnimationFrame(() => field?.scrollIntoView({ block: 'center' }))
      return
    }
    setBusy(true)
    try {
      if (consultation) await api('/demos', 'POST', { name, phone, salonName, time })
      else await api('/contact', 'POST', { name, phone, message })
      setDone(true)
    } catch {
      // The shared API toast reports the failure and the form stays available for corrections.
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={s.backdrop}>
      <div className={s.grid}>
        <div className={s.intro} data-intro>
          <h1>
            {consultation ? (
              <>
                درخواست <span>مشاوره</span>
              </>
            ) : (
              'تماس با ما'
            )}
          </h1>
          {done ? (
            <p>
              {consultation
                ? 'پیش از تماس، تعداد اعضای تیم و شعبه‌ها را یادداشت کنید تا انتخاب اشتراک راحت‌تر شود.'
                : 'در صورت نیاز به اطلاعات بیشتر، از طریق شماره‌ای که وارد کردید با شما تماس می‌گیریم.'}
            </p>
          ) : (
            <p>
              {consultation
                ? 'شماره و زمان مناسب تماس را وارد کنید تا برای مشاورهٔ رایگان با شما تماس بگیریم.'
                : 'سؤال یا پیشنهادی دارید؟ پیام و شمارهٔ تماس خود را برای تیم میرای بفرستید.'}
            </p>
          )}
        </div>
        <Information consultation={consultation} done={done} />
        {done ? (
          <section className={s.confirmed}>
            <span className={s.check}>
              <Check size={30} aria-hidden />
            </span>
            <h2 tabIndex={-1} ref={confirmation}>
              {consultation ? 'درخواست مشاوره ثبت شد' : 'پیام شما ثبت شد'}
            </h2>
            <p>
              {consultation ? (
                <>
                  تیم میرای برای مشاوره با شمارهٔ <bdi dir="ltr">{persianDigits(phone)}</bdi> تماس می‌گیرد.
                </>
              ) : (
                'ممنون که برای ما نوشتید. تیم میرای پیام شما را بررسی می‌کند.'
              )}
            </p>
            {consultation && (
              <div className={s.receipt}>
                <Clock3 size={18} aria-hidden />
                زمان ترجیحی تماس
                <b>{time}</b>
              </div>
            )}
            <Link className={s.button} href="/">
              <ArrowRight size={18} aria-hidden /> بازگشت به خانه
            </Link>
          </section>
        ) : (
          <form
            id={consultation ? undefined : 'contact-form'}
            className={s.form}
            onSubmit={submit}
            noValidate
            aria-busy={busy}
          >
            <div>
              <label htmlFor="name">نام و نام خانوادگی</label>
              <Input
                id="name"
                name="name"
                maxLength={100}
                autoComplete="name"
                required
                readOnly={busy}
                value={name}
                onChange={(event) => setName(event.target.value)}
                {...validity('name')}
              />
              <FieldError message={attempted ? errors.name : ''} id="name-error" />
            </div>
            <div>
              <label htmlFor="phone">شماره موبایل</label>
              <Input
                name="phone"
                id="phone"
                type="tel"
                dir="ltr"
                autoComplete="tel"
                maxLength={24}
                placeholder="۰۹۱۲ ۰۰۰ ۰۰۰۰"
                required
                readOnly={busy}
                value={phone}
                onChange={(event) => setPhone(englishDigits(event.target.value))}
                {...validity('phone')}
              />
              <FieldError message={attempted ? errors.phone : ''} id="phone-error" />
            </div>
            {consultation ? (
              <>
                <div>
                  <label htmlFor="salonName">
                    نام سالن <small>(اختیاری)</small>
                  </label>
                  <Input
                    id="salonName"
                    name="salonName"
                    maxLength={100}
                    autoComplete="organization"
                    readOnly={busy}
                    value={salonName}
                    onChange={(event) => setSalonName(event.target.value)}
                  />
                </div>
                <fieldset className={s.times} disabled={busy}>
                  <legend>
                    زمان ترجیحی تماس <small>(به وقت ایران)</small>
                  </legend>
                  <div>
                    {times.map(({ value, title, range, icon: Icon }) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="time"
                          value={value}
                          checked={value === time}
                          onChange={() => setTime(value)}
                        />
                        <span>
                          <Icon size={20} aria-hidden />
                          {title}
                          <small>{range}</small>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </>
            ) : (
              <div>
                <label htmlFor="message">پیام شما</label>
                <Textarea
                  id="message"
                  name="message"
                  rows={5}
                  maxLength={3000}
                  required
                  readOnly={busy}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  {...validity('message')}
                />
                <FieldError message={attempted ? errors.message : ''} id="message-error" />
              </div>
            )}
            <button disabled={busy} type="submit" className={s.button}>
              {busy ? 'در حال ارسال…' : consultation ? 'ثبت درخواست مشاوره' : 'ارسال پیام'}
              <ArrowLeft size={18} aria-hidden />
            </button>
          </form>
        )}
      </div>
    </section>
  )
}

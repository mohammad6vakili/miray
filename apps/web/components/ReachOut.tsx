'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowUpLeft,
  CalendarDays,
  Check,
  Clock3,
  Headphones,
  NotebookText,
  Video,
} from 'lucide-react'
import Link from 'next/link'
import { api, englishDigits } from '@/lib/api'
import { FieldError, Select, validation } from '@/components/Controls'
import s from './ReachOut.module.css'

const times = ['هر زمان در ساعت کاری', 'صبح، ۹ تا ۱۲', 'ظهر، ۱۲ تا ۱۵', 'عصر، ۱۵ تا ۱۸'].map((label) => ({
  label,
  value: label,
}))

function Information({ demo }: { demo: boolean }) {
  if (demo)
    return (
      <ul className={s.steps}>
        <li>
          <Clock3 size={20} aria-hidden />
          زمان مناسب تماس را انتخاب می‌کنید.
        </li>
        <li>
          <CalendarDays size={20} aria-hidden />
          با شما برای تعیین وقت جلسه هماهنگ می‌کنیم.
        </li>
        <li>
          <Video size={20} aria-hidden />
          پنل را با هم می‌بینیم و به سؤال‌هایتان پاسخ می‌دهیم.
        </li>
      </ul>
    )
  return (
    <div className={s.help}>
      <Link href="/dashboard/support">
        <Headphones size={22} aria-hidden />
        <span>
          پشتیبانی سالن من<small>پیگیری درخواست‌های سالن از داخل پنل</small>
        </span>
        <ArrowUpLeft size={18} aria-hidden />
      </Link>
      <Link href="/docs">
        <NotebookText size={22} aria-hidden />
        <span>
          راهنمای میرای<small>از ساخت حساب تا تمدید اشتراک</small>
        </span>
        <ArrowUpLeft size={18} aria-hidden />
      </Link>
    </div>
  )
}

export function ReachOut({ demo = false }: { demo?: boolean }) {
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
    message: demo ? '' : validation.required(message, 'متن پیام'),
  }

  useEffect(() => {
    if (done) confirmation.current?.focus()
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
    setAttempted(true)
    const first = Object.keys(errors).find((key) => errors[key as keyof typeof errors])
    if (first) {
      event.currentTarget.querySelector<HTMLElement>('#' + first)?.focus()
      return
    }
    setBusy(true)
    try {
      if (demo) await api('/demos', 'POST', { name, phone, salonName, time })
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
        <div className={s.intro}>
          <h1>{demo ? 'درخواست دمو' : 'تماس با ما'}</h1>
          <p>
            {demo
              ? 'در یک جلسهٔ رایگان، میرای را از نزدیک ببینید و دربارهٔ نیازهای سالن خودتان با ما صحبت کنید.'
              : 'سؤال یا پیشنهادی برای تیم میرای دارید؟ پیامتان را بنویسید و شماره‌ای بگذارید که بتوانیم با شما تماس بگیریم.'}
          </p>
        </div>
        <Information demo={demo} />
        {done ? (
          <section className={s.confirmed}>
            <span className={s.check}>
              <Check size={30} aria-hidden />
            </span>
            <h2 tabIndex={-1} ref={confirmation}>
              {demo ? 'درخواست شما ثبت شد' : 'پیام شما ثبت شد'}
            </h2>
            <p>
              {demo ? (
                <>
                  برای هماهنگی جلسه با شمارهٔ <bdi dir="ltr">{phone}</bdi> تماس می‌گیریم.
                </>
              ) : (
                'ممنون که برای ما نوشتید. تیم میرای پیام شما را بررسی می‌کند.'
              )}
            </p>
            <Link className={s.button} href="/">
              بازگشت به خانه <ArrowLeft size={18} aria-hidden />
            </Link>
          </section>
        ) : (
          <form className={s.form} onSubmit={submit} noValidate aria-busy={busy}>
            <div>
              <label htmlFor="name">نام و نام خانوادگی</label>
              <input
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
              <input
                name="phone"
                id="phone"
                type="tel"
                dir="ltr"
                autoComplete="tel"
                maxLength={24}
                placeholder="0912 000 0000"
                required
                readOnly={busy}
                value={phone}
                onChange={(event) => setPhone(englishDigits(event.target.value))}
                {...validity('phone')}
              />
              <FieldError message={attempted ? errors.phone : ''} id="phone-error" />
            </div>
            {demo ? (
              <>
                <div>
                  <label htmlFor="salonName">
                    نام سالن <small>(اختیاری)</small>
                  </label>
                  <input
                    id="salonName"
                    name="salonName"
                    maxLength={100}
                    autoComplete="organization"
                    readOnly={busy}
                    value={salonName}
                    onChange={(event) => setSalonName(event.target.value)}
                  />
                </div>
                <div>
                  <span className={s.caption}>زمان مناسب تماس</span>
                  <Select
                    label="زمان مناسب تماس"
                    value={time}
                    onChange={setTime}
                    options={times}
                    name="time"
                    disabled={busy}
                  />
                </div>
              </>
            ) : (
              <div>
                <label htmlFor="message">پیام شما</label>
                <textarea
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
              {busy ? 'در حال ارسال…' : demo ? 'ثبت درخواست دمو' : 'ارسال پیام'}
              <ArrowLeft size={18} aria-hidden />
            </button>
          </form>
        )}
      </div>
    </section>
  )
}

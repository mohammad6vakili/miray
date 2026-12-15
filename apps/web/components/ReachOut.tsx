'use client'
import { useState, type FormEvent } from 'react'
import { api } from '@/lib/api'
import { ArrowLeft, Check, CalendarCheck2, MessagesSquare } from 'lucide-react'
import Link from 'next/link'

export function ReachOut({ demo = false }: { demo?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setError('')
    setBusy(true)
    try {
      await api(demo ? '/demos' : '/contact', 'POST', values)
      setDone(true)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="reach wide">
      <div>
        <span className="symbol">{demo ? <CalendarCheck2 /> : <MessagesSquare />}</span>
        <h1>{demo ? 'درخواست دمو' : 'تماس با ما'}</h1>
        <p>
          {demo
            ? 'در یک جلسهٔ رایگان، پنل میرای را با هم می‌بینیم و دربارهٔ نیازهای سالن شما صحبت می‌کنیم. برای هماهنگی جلسه، زمان مناسب تماس را انتخاب کنید.'
            : 'سؤالی دارید یا پیشنهادی برای بهتر شدن میرای؟ پیامتان را بنویسید و شماره‌ای بگذارید که بتوانیم با شما تماس بگیریم.'}
        </p>
        {!demo && (
          <Link className="more" href="/dashboard/support">
            پشتیبانی سالن من <ArrowLeft size={17} />
          </Link>
        )}
      </div>
      {done ? (
        <div role="status" className="paper success">
          <span className="symbol">
            <Check />
          </span>
          <h2>{demo ? 'درخواست شما ثبت شد' : 'پیام شما ثبت شد'}</h2>
          <p>
            {demo
              ? 'برای هماهنگی جلسه با شما تماس می‌گیریم.'
              : 'ممنون که برای ما نوشتید. تیم میرای پیامتان را بررسی می‌کند.'}
          </p>
          <Link className="btn outline" href="/">
            بازگشت به خانه
          </Link>
        </div>
      ) : (
        <form className="paper" onSubmit={submit}>
          <label>
            نام و نام خانوادگی
            <input name="name" minLength={2} maxLength={100} autoComplete="name" required />
          </label>
          <label>
            شماره موبایل
            <input
              name="phone"
              type="tel"
              dir="ltr"
              autoComplete="tel"
              maxLength={24}
              placeholder="0912 345 6789"
              required
            />
          </label>
          {demo ? (
            <>
              <label>
                نام سالن <small>(اختیاری)</small>
                <input name="salonName" maxLength={100} autoComplete="organization" />
              </label>
              <label>
                زمان مناسب تماس
                <select name="time">
                  <option>هر زمان در ساعت کاری</option>
                  <option>صبح، ۹ تا ۱۲</option>
                  <option>ظهر، ۱۲ تا ۱۵</option>
                  <option>عصر، ۱۵ تا ۱۸</option>
                </select>
              </label>
            </>
          ) : (
            <label>
              پیام شما
              <textarea name="message" rows={5} maxLength={3000} required />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} type="submit" className="btn">
            {busy ? 'در حال ارسال…' : demo ? 'ثبت درخواست دمو' : 'ارسال پیام'}
            <ArrowLeft size={18} />
          </button>
        </form>
      )}
    </section>
  )
}

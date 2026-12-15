import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import s from './Toolkit.module.css'

export function Toolkit() {
  return (
    <section className={'wide ' + s.tools} id="free-resources" data-reveal>
      <div className="heading">
        <span className="eyebrow">رایگان و بدون ثبت‌نام</span>
        <h2>ابزارهای آماده برای پذیرش سالن</h2>
        <p>کارهای روزانه را علامت بزنید و برای مشتری پیام آماده کنید.</p>
      </div>
      <div className={s.pair}>
        <Link href="/resources/checklist">
          <div className={s.cover}>
            <img
              className="coverPhoto"
              src="/photos/checklist.webp"
              width={750}
              height={500}
              loading="lazy"
              alt=""
            />
          </div>
          <div className={s.copy}>
            <h3>چک‌لیست روزانهٔ سالن</h3>
            <p>
              ۱۲ کار از شروع روز تا تحویل شیفت را به‌ترتیب انجام دهید. از فهرست هم می‌توانید نسخهٔ چاپی بگیرید.
            </p>
            <span className="more">
              باز کردن چک‌لیست <ArrowLeft size={17} />
            </span>
          </div>
        </Link>
        <Link href="/resources/messages">
          <div className={s.cover}>
            <img
              className="coverPhoto"
              src="/photos/messages.webp"
              width={750}
              height={500}
              loading="lazy"
              alt=""
            />
          </div>
          <div className={s.copy}>
            <h3>متن‌های آمادهٔ پیام به مشتری</h3>
            <p>
              از یادآوری نوبت تا پیگیری رضایت مشتری، لحن دلخواهتان را انتخاب کنید و متن را با نام سالن کپی
              کنید.
            </p>
            <span className="more">
              انتخاب متن پیام <ArrowLeft size={17} />
            </span>
          </div>
        </Link>
      </div>
    </section>
  )
}

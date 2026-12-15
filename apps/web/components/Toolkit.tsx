import Link from 'next/link'
import { ArrowLeft, Check, ListChecks, MessagesSquare, CheckCheck, CalendarCheck } from 'lucide-react'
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
          <div className={s.art} aria-hidden>
            <div className={s.paper}>
              <b>
                <ListChecks />
                شروع روز
              </b>
              <span>
                <i>
                  <Check />
                </i>
                بررسی نوبت‌های امروز
              </span>
              <span>
                <i>
                  <Check />
                </i>
                هماهنگی با تیم
              </span>
              <span>
                <i />
                آماده‌سازی میزها
              </span>
            </div>
            <div className={s.pencil} />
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
          <div className={s.art + ' ' + s.messages} aria-hidden>
            <div className={s.chat}>
              <b>
                <MessagesSquare />
                سالن زیبایی پرنیا
              </b>
              سلام نازنین جان، وقت کوتاهی موی شما فردا ساعت ۱۰ صبحه. منتظرت هستیم.
              <span>
                <CheckCheck />
                ۱۸:۲۵
              </span>
            </div>
            <div className={s.reply}>
              <span className="avatar owner" />
              ممنون، می‌بینمتون!
              <CalendarCheck />
            </div>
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

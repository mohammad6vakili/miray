'use client'
import { useState } from 'react'
import { ArrowLeft, ChevronDown, Store, Globe2, CreditCard, Mail } from 'lucide-react'
import Link from 'next/link'
import { teamContact } from '@/lib/navigation'

const steps = [
  {
    icon: Store,
    title: 'اطلاعات سالن',
    text: 'فقط نام و آدرس اینترنتی سالن را وارد کنید. اگر چند سالن دارید، با همان شماره موبایل بین حساب‌هایشان جابه‌جا شوید.',
    link: '/register',
    action: 'ساخت سالن',
  },
  {
    icon: CreditCard,
    title: 'انتخاب و تمدید اشتراک',
    text: 'از یک ماه تا یک سال، مدت اشتراک را خودتان تعیین کنید. تاریخ پایان، مبلغ و سوابق تمدید برای هر سالن جدا نمایش داده می‌شود.',
    link: '/pricing',
    action: 'مقایسهٔ تعرفه‌ها',
  },
  {
    icon: Globe2,
    title: 'آدرس اختصاصی شما',
    text: 'با ساخت سالن یک آدرس رایگان می‌گیرید. اگر دامنهٔ خودتان را خریده‌اید، درخواست اتصال بدهید و راهنمای تنظیمات را در پنل بخوانید.',
    link: '/docs#domains',
    action: 'راهنمای اتصال دامنه',
  },
  {
    icon: Mail,
    title: 'راهنمایی برای سالن شما',
    text: 'دربارهٔ حساب، اشتراک یا دامنهٔ سالن سؤالی دارید؟ در صفحهٔ «تماس با ما» نام، شمارهٔ موبایل و پیامتان را بنویسید.',
    link: teamContact.href,
    action: teamContact.title,
  },
]
export function Workspace() {
  const [current, setCurrent] = useState(0)
  const currentStep = Math.max(0, current)
  const Icon = steps[currentStep].icon
  return (
    <section className="wide workspace" id="workspace" data-reveal>
      <div className="workspaceCopy">
        <span className="eyebrow">پنل مدیریت میرآی</span>
        <h2>از اینجا شروع کنید</h2>
        <div className="steps">
          {steps.map(({ title, text, icon: Step, link, action }, i) => (
            <div key={title} className={i === current ? 'expanded' : ''}>
              <button
                onClick={() => setCurrent(i === current ? -1 : i)}
                aria-expanded={i === current}
                aria-controls={'step-' + i}
              >
                <Step size={21} />
                {title}
                <ChevronDown size={18} />
              </button>
              <div className="stepContent" id={'step-' + i} hidden={i !== current}>
                <p>{text}</p>
                <Link className="more" href={link}>
                  {action}
                  <ArrowLeft size={16} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="workspaceScene">
        <img
          className="coverPhoto"
          loading="lazy"
          src="/owner.webp"
          width={1120}
          height={747}
          alt="مدیر سالن در حال بررسی پنل میرآی با موبایل"
        />
        {current >= 0 && (
          <div className="liveCard" key={current}>
            <span>
              <Icon size={22} />
            </span>
            <div>
              <b>
                {['سالن زیبایی پرنیا', 'اشتراک حرفه‌ای', 'دامنهٔ اختصاصی', 'پیام شما ثبت شد'][currentStep]}
              </b>
              <small>
                {
                  [
                    'parnia.getmiray.ir',
                    'اعتبار تا ۲۵ آبان ۱۴۰۶',
                    'www.parnia.example',
                    'تیم میرآی پیامتان را بررسی می‌کند.',
                  ][currentStep]
                }
              </small>
            </div>
            <i>{['فعال', '۶ ماهه', 'متصل', 'اکنون'][currentStep]}</i>
          </div>
        )}
      </div>
    </section>
  )
}

'use client'
import { useState } from 'react'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { PhotoThumb } from './PhotoThumb'
import { SalonActions } from './SiteSession'
import { teamContact } from '@/lib/navigation'

const steps = [
  {
    photo: 'site',
    title: 'اطلاعات سالن',
    text: 'فقط نام و آدرس اینترنتی سالن را وارد کنید. اگر چند سالن دارید، با همان شماره موبایل بین حساب‌هایشان جابه‌جا شوید.',
    link: '/register',
    action: 'ساخت سالن',
  },
  {
    photo: 'plans',
    title: 'انتخاب و تمدید اشتراک',
    text: 'از یک ماه تا یک سال، مدت اشتراک را خودتان تعیین کنید. تاریخ پایان، مبلغ و سوابق تمدید برای هر سالن جدا نمایش داده می‌شود.',
    link: '/pricing',
    action: 'مقایسهٔ تعرفه‌ها',
  },
  {
    photo: 'domain',
    title: 'آدرس اختصاصی شما',
    text: 'با ساخت سالن یک آدرس رایگان می‌گیرید. اگر دامنهٔ خودتان را خریده‌اید، درخواست اتصال بدهید و راهنمای تنظیمات را در پنل بخوانید.',
    link: '/docs#domains',
    action: 'راهنمای اتصال دامنه',
  },
  {
    photo: 'contact',
    title: 'راهنمایی برای سالن شما',
    text: 'دربارهٔ حساب، اشتراک یا دامنهٔ سالن سؤالی دارید؟ در صفحهٔ «تماس با ما» نام، شمارهٔ موبایل و پیامتان را بنویسید.',
    link: teamContact.href,
    action: teamContact.title,
  },
]
export function Workspace() {
  const [current, setCurrent] = useState(0)
  return (
    <section className="wide workspace" id="workspace">
      <div className="workspaceCopy" data-reveal>
        <span className="eyebrow">پنل مدیریت میرای</span>
        <h2>از اینجا شروع کنید</h2>
        <div className="steps">
          {steps.map(({ title, text, photo, link, action }, i) => (
            <div key={title} className={i === current ? 'expanded' : ''}>
              <button
                onClick={() => setCurrent(i === current ? -1 : i)}
                aria-expanded={i === current}
                aria-controls={'step-' + i}
              >
                <PhotoThumb name={photo} />
                {title}
                <ChevronDown size={18} />
              </button>
              <div className="stepPanel" id={'step-' + i} inert={i !== current}>
                <div className="stepContent">
                  <p>{text}</p>
                  <SalonActions ownerOnly={link === '/register'}>
                    <Link className="more" href={link}>
                      {action}
                      <ArrowLeft size={16} />
                    </Link>
                  </SalonActions>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="workspaceScene" data-reveal>
        <img
          className="coverPhoto"
          loading="lazy"
          src="/photos/manager.webp"
          width={750}
          height={500}
          alt="مدیر سالن در حال بررسی پنل میرای با موبایل"
        />
        {current >= 0 && (
          <div className="liveCard" key={current}>
            <PhotoThumb name={steps[current].photo} />
            <div>
              <b>{['سالن زیبایی پرنیا', 'اشتراک حرفه‌ای', 'دامنهٔ اختصاصی', 'پیام شما ثبت شد'][current]}</b>
              <small>
                {
                  [
                    'parnia.getmiray.ir',
                    'اعتبار تا ۲۵ آبان ۱۴۰۶',
                    'www.parnia.example',
                    'تیم میرای پیامتان را بررسی می‌کند.',
                  ][current]
                }
              </small>
            </div>
            <i>{['فعال', '۶ ماهه', 'متصل', 'اکنون'][current]}</i>
          </div>
        )}
      </div>
    </section>
  )
}

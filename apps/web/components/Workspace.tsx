'use client'
import { useState } from 'react'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { PhotoThumb } from './PhotoThumb'
import { SiteEntry } from './SiteSession'
import { teamContact } from '@/lib/navigation'
import { AccordionPanel } from './Accordion'

const steps = [
  {
    photo: 'site',
    title: 'سالن و شعبه‌ها',
    text: 'با شماره موبایل خود یک سالن بسازید و شعبه‌های آن را در همان پنل ثبت کنید. هر شعبه نشانی و ساعت کاری خودش را دارد.',
  },
  {
    photo: 'plans',
    title: 'انتخاب و تمدید اشتراک',
    text: 'همهٔ شعبه‌ها از یک اشتراک و موجودی پیامک مشترک استفاده می‌کنند. پلن را بر اساس تعداد شعبه‌ها و خدمت‌دهندگان انتخاب کنید.',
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
                type="button"
                onClick={() => setCurrent(i === current ? -1 : i)}
                aria-expanded={i === current}
                aria-controls={'step-' + i}
              >
                <PhotoThumb name={photo} />
                {title}
                <ChevronDown size={18} aria-hidden />
              </button>
              <AccordionPanel id={'step-' + i} expanded={i === current}>
                <div className="stepContent">
                  <p>{text}</p>
                  {link ? (
                    <Link className="more" href={link}>
                      {action}
                      <ArrowLeft size={16} />
                    </Link>
                  ) : (
                    <SiteEntry setup className="more" />
                  )}
                </div>
              </AccordionPanel>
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

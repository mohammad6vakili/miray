import Link from 'next/link'
import { ArrowLeft, ArrowUp, LogIn, Mail, PhoneCall } from 'lucide-react'
import { AppVersion } from '@/components/AppVersion'
import { Brand } from './Brand'
import { Strands } from './Strands'
import { SalonActions, SiteEntry } from './SiteSession'
import { SectionLink } from './Reveal'
import { features } from '@/lib/content'
import { resources, teamContact } from '@/lib/navigation'
import s from './Footer.module.css'

const columns = [
  {
    title: 'امکانات سالن',
    links: ['booking', 'staff', 'crm', 'finance', 'inventory', 'assistant'].map(featureLink),
  },
  {
    title: 'رشد و فروش',
    links: ['site', 'shop', 'academy', 'marketing', 'notifications']
      .map(featureLink)
      .concat([['/features', 'همهٔ امکانات']]),
  },
  {
    title: 'منابع',
    links: [
      ...resources[0].items.map((item) => [item.href, item.title]),
      ['/docs', 'راهنمای استفاده'],
      ['/#questions', 'پرسش‌های متداول'],
    ],
  },
  {
    title: 'میرای',
    links: [
      ['/about', 'دربارهٔ میرای'],
      ['/#roles', 'راهکارهای سالن'],
      ['/#workspace', 'آشنایی با پنل'],
      ['/pricing', 'تعرفه‌ها'],
      ['/consultation', 'درخواست مشاوره'],
      ['/contact', 'تماس با ما'],
    ],
  },
]

function featureLink(id: string) {
  return ['/features/' + id, features.find((feature) => feature.id === id)!.title]
}

export function Footer() {
  return (
    <footer className={s.footer}>
      <div className={s.outro} data-reveal="custom">
        <Strands className={s.strands} />
        <div className={'wide ' + s.wrap}>
          <h2>
            وقت بیشتری برای <em>زیبایی</em>
          </h2>
          <SalonActions adminFallback={<p>سالن‌ها و اشتراک‌ها را در پنل مدیریت میرای ببینید.</p>}>
            <p>اطلاعات سالن، شعبه‌ها و اشتراک‌تان را یک‌جا مدیریت کنید.</p>
          </SalonActions>
          <div className={s.buttons}>
            <SiteEntry />
            <Link className="btn" href="/consultation">
              <PhoneCall size={17} />
              درخواست مشاوره
            </Link>
          </div>
        </div>
      </div>
      <div className="wide">
        <div className={s.grid}>
          <div className={s.company}>
            <Link href="/" aria-label="میرای، صفحهٔ اصلی" className={s.mark}>
              <Brand />
            </Link>
            <p>میرای برای مدیران، متخصصان و مشتریان سالن‌های زیبایی ساخته می‌شود.</p>
            <div className={s.contactLinks}>
              <Link href={teamContact.href} className={s.contact}>
                <Mail size={18} aria-hidden />
                {teamContact.title}
                <ArrowLeft size={15} aria-hidden />
              </Link>
              <Link href="/login" className={s.contact}>
                <LogIn size={18} aria-hidden />
                ورود کارمندان
                <ArrowLeft size={15} aria-hidden />
              </Link>
            </div>
          </div>
          {columns.map(({ title, links }) => (
            <div className={s.column} key={title}>
              <strong>{title}</strong>
              {links.map(([href, label]) => (
                <SectionLink key={href} href={href}>
                  {label}
                </SectionLink>
              ))}
            </div>
          ))}
        </div>
        <div className={s.foot}>
          <div className={s.copyright}>
            <span>تمام حقوق این وب‌سایت برای میرای محفوظ است.</span>
            <AppVersion />
          </div>
          <a href="#top">
            بازگشت به بالا <ArrowUp size={16} />
          </a>
        </div>
      </div>
    </footer>
  )
}

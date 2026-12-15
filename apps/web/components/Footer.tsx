import Link from 'next/link'
import { ArrowLeft, ArrowUp, PhoneCall, Mail } from 'lucide-react'
import { Brand } from './Brand'
import { Strands } from './Strands'
import { SalonActions } from './SiteSession'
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

export function Footer({ signedIn }: { signedIn: boolean }) {
  return (
    <footer className={s.footer}>
      <div className={s.outro} data-reveal="custom">
        <Strands className={s.strands} />
        <div className={'wide ' + s.wrap}>
          <h2>
            وقت بیشتری برای <em>زیبایی</em>
          </h2>
          <SalonActions adminFallback={<p>سالن‌ها و اشتراک‌ها را در پنل مدیریت میرای ببینید.</p>}>
            <p>با یک شماره موبایل، پنل سالن‌تان را بسازید.</p>
          </SalonActions>
          <div className={s.buttons}>
            <SalonActions
              adminFallback={
                <Link className="btn" href="/admin">
                  مدیریت میرای <ArrowLeft size={18} />
                </Link>
              }
            >
              <Link className="btn" href={signedIn ? '/dashboard' : '/register'}>
                {signedIn ? 'ورود به پنل' : 'شروع رایگان'}
                <ArrowLeft size={18} />
              </Link>
            </SalonActions>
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
            <Link href={teamContact.href} className={s.contact}>
              <Mail size={18} />
              {teamContact.title}
              <ArrowLeft size={15} />
            </Link>
          </div>
          {columns.map(({ title, links }) => (
            <div className={s.column} key={title}>
              <strong>{title}</strong>
              {links.map(([href, label]) => (
                <Link key={href} href={href}>
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </div>
        <div className={s.foot}>
          <span>تمام حقوق این وب‌سایت برای میرای محفوظ است.</span>
          <Link href="#top" replace>
            بازگشت به بالا <ArrowUp size={16} />
          </Link>
        </div>
      </div>
    </footer>
  )
}

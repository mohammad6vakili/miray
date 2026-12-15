import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import s from './Resource.module.css'

interface ResourceProps {
  type: 'messages' | 'checklist'
  title: string
  description: string
  children: React.ReactNode
}

export function Resource({ type, title, description, children }: ResourceProps) {
  const messages = type === 'messages'
  return (
    <section className={s.page}>
      <div className={'wide ' + s.wrap}>
        <div className={s.intro} data-intro>
          <picture>
            <source media="(max-width: 740px)" srcSet={'/photos/thumbs/' + type + '.webp'} />
            <img src={'/photos/' + type + '.webp'} width={750} height={500} alt="" />
          </picture>
          <div className={s.label}>ابزارهای رایگان میرای</div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {children}
        <nav className={s.links} aria-label="منابع مرتبط">
          <Link className="more" href={messages ? '/resources/checklist' : '/resources/messages'}>
            {messages ? 'چک‌لیست روزانهٔ سالن' : 'متن‌های آمادهٔ پیام به مشتری'}
            <ArrowLeft size={17} aria-hidden />
          </Link>
          <div>
            برای مدیریت سالن راهنمایی می‌خواهید؟
            <Link href="/consultation" className="more">
              درخواست مشاوره <ArrowLeft size={17} aria-hidden />
            </Link>
          </div>
        </nav>
      </div>
    </section>
  )
}

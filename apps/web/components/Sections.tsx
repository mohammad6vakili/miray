import Link from 'next/link'
import { Plus, ArrowLeft } from 'lucide-react'
import { articles } from '@/lib/articles'
import { faqs } from '@/lib/content'
import { teamContact } from '@/lib/navigation'

export function FAQ({ questions = faqs }: { questions?: readonly (readonly string[])[] }) {
  return (
    <section className="faq block wide" id="questions">
      <div data-reveal>
        <h2>پرسش‌های متداول</h2>
        <p>پاسخ سؤال‌تان را پیدا نکردید؟</p>
        <Link className="more" href={teamContact.href}>
          {teamContact.title} <ArrowLeft size={17} />
        </Link>
      </div>
      <div>
        {questions.map(([q, a]) => (
          <details key={q} data-reveal>
            <summary>
              {q}
              <Plus size={22} />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
export function Intro({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="intro">
      <h1>{title}</h1>
      <p>{children}</p>
    </div>
  )
}
export function Magazine() {
  return (
    <div className="magazine" data-cards>
      {articles.map((post) => (
        <Link key={post.slug} href={'/blog/' + post.slug}>
          <div className="story">
            <img src={post.image} loading="lazy" alt="" className="coverPhoto" />
          </div>
          <span>{post.topic}</span>
          <h3>{post.title}</h3>
          <p>{post.intro}</p>
          <span className="more">
            خواندن مطلب <ArrowLeft size={16} />
          </span>
        </Link>
      ))}
    </div>
  )
}

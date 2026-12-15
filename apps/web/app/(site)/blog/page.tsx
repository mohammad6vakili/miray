import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Intro, Start } from '@/components/Sections'
import { articles } from '@/lib/articles'
export const metadata = { title: 'وبلاگ' }
export default function Blog() {
  return (
    <>
      <section className="wide">
        <Intro title="وبلاگ میرای">یادداشت‌هایی برای صاحبان سالن‌های زیبایی و اعضای تیمشان</Intro>
        <div className="featureGrid">
          {articles.map((a) => (
            <Link key={a.slug} href={'/blog/' + a.slug}>
              <span style={{ color: '#bf0061' }}>{a.topic}</span>
              <h2>{a.title}</h2>
              <p>{a.intro}</p>
              <span className="more" style={{ marginTop: 20 }}>
                خواندن مطلب <ArrowLeft size={17} />
              </span>
            </Link>
          ))}
        </div>
      </section>
      <Start />
    </>
  )
}

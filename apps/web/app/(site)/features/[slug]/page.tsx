import { features } from '@/lib/content'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { BackLink } from '@/components/BackLink'
import { Check, ArrowLeft } from 'lucide-react'
import type { CSSProperties } from 'react'

type Props = { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const feature = features.find((f) => f.id === slug)
  return { title: feature?.title, description: feature?.text }
}

export default async function Page({ params }: Props) {
  const { slug } = await params
  const f = features.find((t) => t.id === slug)
  if (!f) notFound()
  const next = features[(features.indexOf(f) + 1) % features.length]
  return (
    <article
      className="wide featureDetail"
      style={{ '--feature-surface': f.bg, '--feature-accent': f.color } as CSSProperties}
    >
      <div className="breadcrumb">
        <BackLink href="/features" label="بازگشت به امکانات میرای" />
        {f.title}
      </div>
      <div className="detailBody">
        <div>
          <h1>{f.heading}</h1>
          <p>{f.text}</p>
          <div className="checkList">
            {f.items.map((item) => (
              <div key={item}>
                <Check size={18} aria-hidden />
                {item}
              </div>
            ))}
          </div>
        </div>
        <aside>
          <img src={'/photos/' + f.id + '.webp'} width={750} height={500} alt="" />
          <div>
            <span className="eyebrow">یک روز در سالن</span>
            <h2>{f.situation}</h2>
            <p>{f.example}</p>
          </div>
        </aside>
      </div>
      <div className="rowHeading">
        {f.id === 'staff' ? (
          <p>
            مدیریت کارکنان در هر سه پلن فعال است.{' '}
            <Link className="more" href="/docs#staff">
              راهنمای دعوت همکار
            </Link>
          </p>
        ) : (
          <p>این قابلیت در برنامهٔ توسعهٔ میرای قرار دارد.</p>
        )}
        <Link className="more" href={'/features/' + next.id}>
          آشنایی با {next.title}
          <ArrowLeft size={17} />
        </Link>
      </div>
    </article>
  )
}

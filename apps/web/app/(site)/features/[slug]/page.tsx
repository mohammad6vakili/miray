import { features } from '@/lib/content'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft, Check, ArrowLeft } from 'lucide-react'
import { Start } from '@/components/Sections'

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
    <>
      <article className="wide featureDetail">
        <Link className="breadcrumb" href="/features">
          امکانات میرای <ChevronLeft size={16} /> {f.title}
        </Link>
        <div className="detailBody">
          <div>
            <span className="symbol" style={{ background: f.bg, color: f.color }}>
              <f.icon size={26} />
            </span>
            <h1>{f.heading}</h1>
            <p>{f.text}</p>
            <div className="checkList">
              {f.items.map((item) => (
                <div key={item}>
                  <Check size={18} color={f.color} />
                  {item}
                </div>
              ))}
            </div>
          </div>
          <aside style={{ background: f.bg }}>
            <span className="eyebrow" style={{ color: f.color }}>
              یک روز در سالن
            </span>
            <h2>{f.situation}</h2>
            <p>{f.example}</p>
          </aside>
        </div>
        <div className="rowHeading">
          <p>این قابلیت در برنامهٔ توسعهٔ میرای قرار دارد.</p>
          <Link className="more" href={'/features/' + next.id}>
            آشنایی با {next.title}
            <ArrowLeft size={17} />
          </Link>
        </div>
      </article>
      <Start />
    </>
  )
}

import { features } from '@/lib/content'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft, Check } from 'lucide-react'
import { Start } from '@/components/Sections'
type Props = { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  return { title: features.find((f) => f.id === slug)?.title }
}
export default async function Page({ params }: Props) {
  const { slug } = await params
  const f = features.find((t) => t.id === slug)
  if (!f) notFound()
  return (
    <>
      <article className="article">
        <Link href="/features">
          امکانات میرای <ChevronLeft size={16} /> {f.title}
        </Link>
        <div className="featureHead" style={{ background: f.bg }}>
          <f.icon size={42} color={f.color} />
          <span>در برنامهٔ توسعه</span>
        </div>
        <h1>{f.heading}</h1>
        <p>{f.text}</p>
        <h2>امکانات {f.title}</h2>
        {f.items.map((item) => (
          <p className="check" key={item}>
            <Check size={19} color={f.color} />
            {item}
          </p>
        ))}
      </article>
      <Start />
    </>
  )
}

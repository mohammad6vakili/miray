import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { articles } from '@/lib/articles'
import { Start } from '@/components/Sections'
type Props = { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  return { title: articles.find((a) => a.slug === slug)?.title }
}
export default async function Post({ params }: Props) {
  const { slug } = await params
  const post = articles.find((a) => a.slug === slug)
  if (!post) notFound()
  return (
    <>
      <article className="article">
        <Link href="/blog">
          وبلاگ میرای <ChevronLeft size={16} /> {post.topic}
        </Link>
        <h1>{post.title}</h1>
        <p>{post.intro}</p>
        <div className="story">
          <img className="coverPhoto" src={post.image} alt="" />
        </div>
        {post.parts.map(([title, text]) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{text}</p>
          </section>
        ))}
      </article>
      <Start />
    </>
  )
}

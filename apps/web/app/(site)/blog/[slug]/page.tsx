import { BackLink } from '@/components/BackLink'
import { notFound, permanentRedirect } from 'next/navigation'
import { articles } from '@/lib/articles'
type Props = { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  return { title: articles.find((a) => a.slug === slug)?.title }
}
export default async function Post({ params }: Props) {
  const { slug } = await params
  if (slug === 'salon-demo') permanentRedirect('/blog/salon-consultation')
  const post = articles.find((a) => a.slug === slug)
  if (!post) notFound()
  return (
    <article className="article">
      <div className="breadcrumb">
        <BackLink href="/blog" label="بازگشت به وبلاگ میرای" />
        {post.topic}
      </div>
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
  )
}

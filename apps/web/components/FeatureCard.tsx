import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import type { features } from '@/lib/content'

type Props = {
  feature: (typeof features)[number]
  heading: 'h2' | 'h3'
}

export function FeatureCard({ feature, heading: Heading }: Props) {
  return (
    <Link className="featureCard" href={'/features/' + feature.id}>
      <div className="featurePhoto" style={{ background: feature.bg }}>
        <img
          src={'/photos/' + feature.id + '.webp'}
          loading="lazy"
          decoding="async"
          alt=""
          width={750}
          height={500}
        />
      </div>
      <Heading>{feature.title}</Heading>
      <p>{feature.text}</p>
      <span className="more">
        {feature.id === 'staff' ? 'فعال در همهٔ پلن‌ها' : 'در راه'} · جزئیات{' '}
        <ArrowLeft size={17} aria-hidden />
      </span>
    </Link>
  )
}

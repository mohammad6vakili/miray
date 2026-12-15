'use client'
import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { FeatureCard } from './FeatureCard'
import { products } from '@/lib/navigation'

export function FeaturePreview() {
  const [tab, setTab] = useState(0)
  return (
    <section className="roadmap" id="capabilities">
      <div className="wide">
        <div className="heading">
          <span className="eyebrow">در راه میرای</span>
          <h2>برای هر بخش از کار سالن</h2>
          <p>با ابزارهایی آشنا شوید که به‌تدریج به پنل شما اضافه می‌شوند.</p>
        </div>
        <div className="segments" style={{ '--tab': tab } as React.CSSProperties}>
          {products.map(({ title: name }, i) => (
            <button key={name} aria-pressed={tab === i} onClick={() => setTab(i)}>
              {name}
            </button>
          ))}
        </div>
        <div className="tools" data-reveal="custom">
          {products[tab].items.map((feature) => (
            <FeatureCard key={feature.id} feature={feature} heading="h3" />
          ))}
        </div>
        <Link className="more" href="/features">
          همهٔ امکانات میرای <ArrowLeft size={18} />
        </Link>
      </div>
    </section>
  )
}

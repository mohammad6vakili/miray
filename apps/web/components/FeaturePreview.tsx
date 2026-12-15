'use client'
import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

import { products } from '@/lib/navigation'
export function FeaturePreview() {
  const [tab, setTab] = useState(0)
  return (
    <section className="roadmap" id="capabilities" data-reveal>
      <div className="wide">
        <div className="heading">
          <span className="eyebrow">در راه میرای</span>
          <h2>برای هر بخش از کار سالن</h2>
          <p>با ابزارهایی آشنا شوید که به‌تدریج به پنل شما اضافه می‌شوند.</p>
        </div>
        <div className="segments">
          {products.map(({ title: name }, i) => (
            <button key={name} aria-pressed={tab === i} onClick={() => setTab(i)}>
              {name}
            </button>
          ))}
        </div>
        <div key={tab} className="tools">
          {products[tab].items.map((feature) => {
            return (
              <Link key={feature.id} href={feature.href}>
                <span className="symbol" style={{ background: feature.bg, color: feature.color }}>
                  <feature.icon size={25} strokeWidth={1.75} />
                </span>
                <h3>{feature.title}</h3>
                <p>{feature.text}</p>
                <span className="more">
                  جزئیات <ArrowLeft size={17} />
                </span>
              </Link>
            )
          })}
        </div>
        <Link className="more" href="/features">
          همهٔ امکانات میرای <ArrowLeft size={18} />
        </Link>
      </div>
    </section>
  )
}

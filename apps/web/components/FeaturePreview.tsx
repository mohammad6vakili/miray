'use client'
import { useState } from 'react'
import { features } from '@/lib/content'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

export function FeaturePreview() {
  const [tab, setTab] = useState(0)
  const current = features[tab]
  return (
    <section className="featureBlock">
      <div className="wide">
        <div className="tools">
          {features.slice(0, 7).map((f, i) => (
            <button key={f.id} onClick={() => setTab(i)} aria-pressed={tab === i}>
              <span style={{ background: f.bg, color: f.color }}>
                <f.icon size={26} strokeWidth={1.8} />
              </span>
              {f.title}
            </button>
          ))}
        </div>
        <div className="preview" style={{ background: current.bg }}>
          <div>
            <span className="coming">در برنامهٔ توسعه</span>
            <h2>{current.heading}</h2>
            <p>{current.text}</p>
            <Link href={'/features/' + current.id} className="more">
              آشنایی با {current.title}
              <ArrowLeft size={17} />
            </Link>
          </div>
          <ul>
            {current.items.map((item, i) => (
              <li key={item}>
                <span style={{ background: current.bg, color: current.color }}>
                  {(i + 1).toLocaleString('fa-IR')}
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <Link href="/features" className="more">
          دیدن همهٔ امکانات میرای
          <ArrowLeft size={17} />
        </Link>
      </div>
    </section>
  )
}

import { features } from '@/lib/content'
import { Intro, Start } from '@/components/Sections'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
export const metadata = { title: 'امکانات' }
export default function Page() {
  return (
    <>
      <section className="wide">
        <Intro title="امکانات میرای">
          امروز می‌توانید سالن بسازید و اشتراک و دامنه را مدیریت کنید. با امکاناتی که در مراحل بعدی به پنل شما
          اضافه می‌شوند، آشنا شوید.
        </Intro>
        <div className="featureGrid">
          {features.map((f) => (
            <Link href={'/features/' + f.id} key={f.id}>
              <span className="symbol" style={{ background: f.bg, color: f.color }}>
                <f.icon />
              </span>
              <h2>
                {f.title}
                <ArrowLeft size={20} />
              </h2>
              <p>{f.text}</p>
            </Link>
          ))}
        </div>
      </section>
      <Start />
    </>
  )
}

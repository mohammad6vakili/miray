import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import type { SalonPortal } from '@/lib/api'
import { Brand } from './Brand'
import s from './SalonLanding.module.css'

export function SalonLanding({ salon }: { salon: SalonPortal }) {
  return (
    <main className={s.screen}>
      <section className={s.card}>
        <div className={s.copy}>
          <Brand />
          <h1>{salon.name}</h1>
          {salon.suspended && <p>دسترسی مشتریان این سالن موقتاً محدود است.</p>}
          <Link className={s.primary} href="/login">
            {salon.suspended ? 'ورود به سالن' : 'ورود یا ثبت‌نام'} <ArrowLeft size={18} />
          </Link>
        </div>
        <div className={s.photo} aria-hidden="true" />
      </section>
    </main>
  )
}

'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { PanelLoading } from '@/components/PanelLoading'
import { api, type Session } from '@/lib/api'
import { dashboardSalon, planChoice, setupDestination } from '@/lib/salon-routes'
import s from '@/components/PanelLoading.module.css'
import d from '../dashboard/dashboard.module.css'

export function LaunchSalon() {
  const started = useRef(false)
  const [fallback, setFallback] = useState('')
  useEffect(() => {
    if (started.current) return
    started.current = true
    const destination = setupDestination(planChoice(new URLSearchParams(location.search)))
    const token = location.hash.slice(1)
    history.replaceState(null, '', location.pathname + location.search)
    async function openSalon() {
      if (token) {
        try {
          await api('/auth/launch', 'POST', { token })
          return location.replace(destination)
        } catch {
          // A lost response can leave a valid owner session on this host.
        }
      }
      const session = await api<Session>('/me').catch(() => null)
      const salon = session && dashboardSalon(session)
      if (salon && !salon.staff) return location.replace(destination)
      setFallback('/login?' + new URLSearchParams({ next: destination, reauth: '1' }))
    }
    void openSalon()
  }, [])

  if (!fallback) return <PanelLoading title="در حال آماده‌سازی پنل سالن شما…" />

  return (
    <main className={s.screen}>
      <section className={s.content}>
        <h1>سالن شما آماده است</h1>
        <p>برای باز کردن پنل، با شماره موبایل و رمز عبور خود وارد شوید.</p>
        <Link className={d.primary} href={fallback}>
          ورود به سالن
        </Link>
      </section>
    </main>
  )
}

'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { PanelLoading } from '@/components/PanelLoading'
import { api } from '@/lib/api'
import { planChoice, setupDestination } from '@/lib/salon-routes'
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
      try {
        if (token) await api('/auth/launch', 'POST', { token })
        else await api('/me')
        location.replace(destination)
      } catch {
        setFallback('/login?next=' + encodeURIComponent(destination))
      }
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

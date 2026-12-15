'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { ArrowLeft, ChevronRight, Store } from 'lucide-react'
import { api, englishDigits, plans, type Salon } from '@/lib/api'
import { errorMessage, Notice, useDashboard } from '../shared'
import s from '../dashboard.module.css'

export default function CreateSalon() {
  const { salon, saveSalon } = useDashboard()
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const selected = useSearchParams().get('plan')
  const plan = plans.find((p) => p.id === selected)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    if (name.trim().length < 2) return setError('نام سالن را کامل بنویسید.')
    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) {
      return setError('آدرس را با ۳ تا ۴۰ حرف انگلیسی یا عدد بنویسید. خط تیره فقط در وسط آدرس مجاز است.')
    }
    setSaving(true)
    setError('')
    try {
      const result = await api<Salon>('/salons', 'POST', { name: name.trim(), slug })
      saveSalon(result)
      router.replace(plan ? '/dashboard/subscription?plan=' + plan.id : '/dashboard')
    } catch (err) {
      setError(errorMessage(err))
      setSaving(false)
    }
  }

  return (
    <section className={s.onboard + ' ' + s.panel}>
      <span className={s.icon + ' ' + s.rose}>
        <Store size={29} />
      </span>
      <h1>{salon ? 'افزودن سالن جدید' : 'سالن خود را بسازید'}</h1>
      <p>
        {plan
          ? 'بعد از ساخت سالن، اشتراک ' + plan.name + ' را بررسی می‌کنید.'
          : 'برای شروع فقط نام و آدرس اینترنتی سالن را وارد کنید.'}
      </p>
      <form className={s.stack} onSubmit={submit}>
        <label className={s.field}>
          نام سالن
          <input
            required
            minLength={2}
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="مثلاً سالن زیبایی یاس"
            autoComplete="organization"
          />
        </label>
        <label className={s.field}>
          آدرس اینترنتی سالن
          <span className={s.suffix} dir="ltr">
            <input
              required
              dir="ltr"
              value={slug}
              onChange={(event) => setSlug(englishDigits(event.target.value).trim().toLowerCase())}
              maxLength={40}
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
              placeholder="yas"
            />
            .getmiray.ir
          </span>
          <span className={s.subtle}>با حروف انگلیسی و عدد بنویسید. این آدرس بعداً قابل تغییر نیست.</span>
        </label>
        <Notice kind="error">{error}</Notice>
        <button className={s.primary} type="submit" disabled={saving}>
          {saving ? 'در حال ساخت سالن…' : 'ساخت سالن'} <ArrowLeft size={18} />
        </button>
      </form>
      {salon && (
        <Link className={s.textAction} href="/dashboard">
          <ChevronRight size={17} /> بازگشت به سالن فعلی
        </Link>
      )}
    </section>
  )
}

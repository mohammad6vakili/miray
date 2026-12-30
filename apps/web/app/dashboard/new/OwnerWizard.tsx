'use client'

import { useEffect, useState } from 'react'
import { ArrowUpLeft } from 'lucide-react'
import { api } from '@/lib/api'
import { useSearchParams } from 'next/navigation'
import { planChoice } from '@/lib/salon-routes'
import { useSalonSetup } from '../shared'
import { SalonWizard } from './SalonWizard'
import c from './Onboarding.module.css'

export function OwnerWizard({ suffix }: { suffix: string }) {
  const setup = useSalonSetup()
  const query = useSearchParams()
  const [addresses, setAddresses] = useState<{ id: string; name: string; url: string }[]>([])
  useEffect(() => {
    if (setup.needsPassword) return
    const controller = new AbortController()
    api<typeof addresses>('/salons/mine', 'GET', undefined, controller.signal)
      .then(setAddresses)
      .catch(() => {})
    return () => controller.abort()
  }, [setup.needsPassword])
  return (
    <>
      <SalonWizard mode="owner" {...setup} suffix={suffix} initialPlan={planChoice(query)} />
      {!!addresses.length && (
        <section className={c.owned} aria-labelledby="registered-salons">
          <h2 id="registered-salons">سالن‌های ثبت‌شدهٔ شما</h2>
          <ul>
            {addresses.map(({ id, name, url }) => (
              <li key={id}>
                <a href={url}>
                  <span>
                    <strong>{name}</strong>
                    <small dir="ltr">{new URL(url).host}</small>
                  </span>
                  <ArrowUpLeft size={16} aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

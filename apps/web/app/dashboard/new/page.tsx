'use client'

import { useSearchParams } from 'next/navigation'
import { planChoice } from '@/lib/salon-routes'
import { useSalonSetup } from '../shared'
import { SalonWizard } from './SalonWizard'

export default function CreateSalon() {
  const setup = useSalonSetup()
  const query = useSearchParams()
  return <SalonWizard mode="owner" {...setup} initialPlan={planChoice(query)} />
}

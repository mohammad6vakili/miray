'use client'

import { salonProvider } from '@/lib/api'
import { StaffHome } from '../staff/StaffHome'
import { useDashboard } from '../shared'

export default function ProviderPage() {
  const { salon } = useDashboard()
  const membership = salonProvider(salon)
  return salon && membership ? <StaffHome salon={salon} membership={membership} personalOnly /> : null
}

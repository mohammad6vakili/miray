'use client'

import { StaffHome } from '../staff/StaffHome'
import { useDashboard } from '../shared'

export default function ProviderPage() {
  const { salon } = useDashboard()
  const membership = salon?.provider ?? salon?.staff
  return salon && membership ? <StaffHome salon={salon} membership={membership} personalOnly /> : null
}

'use client'

import { usePathname } from 'next/navigation'
import { DashboardContentSkeleton } from './DashboardSkeleton'

export default function Loading() {
  const path = usePathname()
  return <DashboardContentSkeleton path={path} />
}

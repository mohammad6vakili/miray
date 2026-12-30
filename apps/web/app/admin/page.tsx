import { notFound } from 'next/navigation'
import { platformSuffix, requestHost } from '@/lib/portal'
import { Suspense } from 'react'
import { AdminSkeleton } from './AdminSkeleton'
import { Admin } from './Admin'

export const metadata = {
  title: 'مدیریت میرای',
  robots: { index: false, follow: false },
}

export default async function Page() {
  const host = (await requestHost()).replace(/:\d+$/, '').replace(/\.$/, '')
  const suffix = platformSuffix(host)
  if (host !== suffix) notFound()
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Admin suffix={suffix} />
    </Suspense>
  )
}

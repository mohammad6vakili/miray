import { Suspense } from 'react'
import { AdminSkeleton } from './AdminSkeleton'
import { Admin } from './Admin'

export const metadata = {
  title: 'مدیریت میرای',
  robots: { index: false, follow: false },
}

export default function Page() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Admin />
    </Suspense>
  )
}

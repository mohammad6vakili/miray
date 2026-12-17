import { Suspense } from 'react'
import { PanelLoading } from '@/components/PanelLoading'
import { Admin } from './Admin'

export const metadata = {
  title: 'مدیریت میرای',
  robots: { index: false, follow: false },
}

export default function Page() {
  return (
    <Suspense fallback={<PanelLoading />}>
      <Admin />
    </Suspense>
  )
}

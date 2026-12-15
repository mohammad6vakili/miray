import { Suspense } from 'react'
import { Admin } from './Admin'

export const metadata = {
  title: 'مدیریت میرآی',
  robots: { index: false, follow: false },
}

export default function Page() {
  return (
    <Suspense fallback={<p role="status">در حال بارگذاری…</p>}>
      <Admin />
    </Suspense>
  )
}

import type { Metadata } from 'next'
import { ToastHost } from '@/components/Controls'
import '@fontsource-variable/vazirmatn'
import '@fontsource-variable/manrope'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'میرای | مدیریت سالن زیبایی', template: '%s | میرای' },
  description:
    'با میرای برای سالن زیبایی خود حساب بسازید، اشتراک و دامنه‌تان را مدیریت کنید و با تیم میرای در تماس باشید.',
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body>
        <ToastHost />
        {children}
      </body>
    </html>
  )
}

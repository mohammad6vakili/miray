import type { Metadata } from 'next'
import { ToastHost } from '@/components/Controls'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'میرآی | مدیریت سالن زیبایی', template: '%s | میرآی' },
  description:
    'با میرآی برای سالن زیبایی خود حساب بسازید، اشتراک و دامنه‌تان را مدیریت کنید و با تیم میرآی در تماس باشید.',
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

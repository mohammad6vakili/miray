import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { themeCookie } from '../../../packages/contracts'
import { ToastHost } from '@/components/Controls'
import { PlatformScrollbars } from '@/components/PlatformScrollbars'
import 'overlayscrollbars/overlayscrollbars.scriptingenabled.css'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'میرای | مدیریت سالن زیبایی', template: '%s | میرای' },
  description:
    'با میرای برای سالن زیبایی خود حساب بسازید، اشتراک و دامنه‌تان را مدیریت کنید و با تیم میرای در تماس باشید.',
}
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get(themeCookie)?.value === 'dark' ? 'dark' : 'light'
  return (
    <html lang="fa" dir="rtl" data-theme={theme} data-overlayscrollbars-initialize>
      <body data-overlayscrollbars-initialize>
        <PlatformScrollbars />
        <ToastHost />
        {children}
      </body>
    </html>
  )
}

import { cookies } from 'next/headers'
import { requestHost, requestPortal } from '@/lib/portal'
import { SalonLanding } from '@/components/SalonLanding'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { Reveal } from '@/components/Reveal'
import { SiteSession } from '@/components/SiteSession'
import './site.css'
import './motion.css'

export default async function Site({ children }: { children: React.ReactNode }) {
  const portal = await requestPortal(await requestHost())
  if (portal) return <SalonLanding salon={portal} />
  const signedIn = (await cookies()).has('miray_session')
  return (
    <div className="site" id="top">
      <SiteSession signedIn={signedIn}>
        <Header />
        <main>{children}</main>
        <Footer />
      </SiteSession>
      <Reveal />
    </div>
  )
}

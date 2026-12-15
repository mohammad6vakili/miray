import { PlanGuide } from '@/components/PlanGuide'
import { Intro, Pricing, FAQ, Start } from '@/components/Sections'
export const metadata = { title: 'تعرفه‌ها' }
export default function Page() {
  return (
    <>
      <section className="wide">
        <Intro title="تعرفه‌های میرای">
          با توجه به تعداد اعضای تیم و شعبه‌هایتان، اشتراک مناسب را انتخاب کنید.
        </Intro>
        <PlanGuide />
        <Pricing />
      </section>
      <FAQ />
      <Start />
    </>
  )
}

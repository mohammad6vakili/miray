import { Intro, Start, Magazine } from '@/components/Sections'
export const metadata = { title: 'مجلهٔ میرای' }
export default function Blog() {
  return (
    <>
      <section className="wide">
        <Intro title="مجلهٔ میرای">یادداشت‌هایی برای صاحبان سالن‌های زیبایی و اعضای تیمشان</Intro>
        <Magazine />
      </section>
      <Start />
    </>
  )
}

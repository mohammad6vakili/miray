import { Intro, Magazine } from '@/components/Sections'
export const metadata = { title: 'مجلهٔ میرآی' }
export default function Blog() {
  return (
    <section className="wide">
      <Intro title="مجلهٔ میرآی">یادداشت‌هایی برای صاحبان سالن‌های زیبایی و اعضای تیمشان</Intro>
      <Magazine />
    </section>
  )
}

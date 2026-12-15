import { Resource } from '../Resource'
import { Checklist } from './Checklist'

export const metadata = {
  title: 'چک‌لیست روزانهٔ سالن',
  description:
    'کارهای سالن زیبایی را از شروع تا پایان روز در این فهرست علامت بزنید یا چک‌لیست را برای تیم خود چاپ کنید.',
}

export default function Page() {
  return (
    <Resource
      type="checklist"
      title={metadata.title}
      description="هر کار را که انجام دادید علامت بزنید یا فهرست را برای تیم سالن چاپ کنید."
    >
      <Checklist />
    </Resource>
  )
}

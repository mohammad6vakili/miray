import type { Metadata } from 'next'
import { Payment } from './Payment'

export const metadata: Metadata = {
  title: 'پرداخت به سالن',
  description: 'مشاهده و پرداخت صورتحساب سالن از طریق میرای',
  robots: { index: false, follow: false },
  referrer: 'same-origin',
}

type Props = {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function PayPage({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const value = (key: string) => (typeof query[key] === 'string' ? query[key] : '')
  const callback = ['checkoutId', 'Authority', 'Status'].some((key) => key in query)
    ? { checkoutId: value('checkoutId'), authority: value('Authority'), status: value('Status') }
    : null
  return <Payment key={id + JSON.stringify(callback)} id={id} callback={callback} />
}

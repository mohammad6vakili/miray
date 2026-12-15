import { Resource } from '../Resource'
import { Messages } from './Messages'

export const metadata = {
  title: 'متن‌های آمادهٔ پیام به مشتری',
  description:
    'برای یادآوری نوبت، جابه‌جایی زمان، اعلام وقت خالی و پیگیری رضایت مشتری سالن، متن مناسب را انتخاب و شخصی‌سازی کنید.',
}

export default function Page() {
  return (
    <Resource
      type="messages"
      title={metadata.title}
      description="موضوع پیام را انتخاب کنید، جزئیات را بنویسید و متن دلخواهتان را برای ارسال کپی کنید."
    >
      <Messages />
    </Resource>
  )
}

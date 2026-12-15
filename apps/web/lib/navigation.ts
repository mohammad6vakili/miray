import {
  BookOpen,
  MessagesSquare,
  Headphones,
  ListChecks,
  CircleHelp,
  Newspaper,
  SlidersHorizontal,
  Globe2,
  type LucideIcon,
} from 'lucide-react'
import { features } from './content'

type MenuItem = { href: string; title: string; note: string; icon: LucideIcon }
type MenuGroup = { title: string; items: MenuItem[] }

function product(id: string, note: string) {
  const feature = features.find((f) => f.id === id)!
  return { href: '/features/' + id, ...feature, note }
}
export const products = [
  {
    title: 'مدیریت سالن',
    items: [
      product('booking', 'تقویم و رزرو آنلاین'),
      product('staff', 'شیفت‌ها و وظایف تیم'),
      product('finance', 'درآمد، هزینه و دستمزد'),
      product('inventory', 'موجودی و مصرف مواد'),
    ],
  },
  {
    title: 'ارتباط با مشتری',
    items: [
      product('crm', 'پرونده و سوابق مراجعه'),
      product('assistant', 'رزرو نوبت با تماس تلفنی'),
      product('notifications', 'یادآوری و تغییر ساعت'),
      product('marketing', 'کمپین و تولید محتوا'),
    ],
  },
  {
    title: 'فروش و آموزش',
    items: [
      product('site', 'معرفی خدمات و نمونه‌کارها'),
      product('shop', 'فروش آنلاین محصولات'),
      product('academy', 'دوره‌ها و کلاس‌های زنده'),
    ],
  },
]

export const resources: MenuGroup[] = [
  {
    title: 'برای تیم سالن',
    items: [
      {
        href: '/resources/checklist',
        title: 'چک‌لیست روزانه',
        note: 'از باز کردن سالن تا پایان شیفت',
        icon: ListChecks,
      },
      {
        href: '/resources/messages',
        title: 'متن‌های آمادهٔ پیام',
        note: 'یادآوری نوبت و پیگیری مشتری',
        icon: MessagesSquare,
      },
      { href: '/blog', title: 'مجلهٔ میرای', note: 'تجربه‌ها و نکات مدیریت سالن', icon: Newspaper },
      {
        href: '/pricing#guide',
        title: 'راهنمای انتخاب اشتراک',
        note: 'پیشنهاد پلن برای سالن شما',
        icon: SlidersHorizontal,
      },
    ],
  },
  {
    title: 'راهنما و پشتیبانی',
    items: [
      { href: '/docs', title: 'راهنمای استفاده', note: 'شروع کار با پنل میرای', icon: BookOpen },
      { href: '/docs#domains', title: 'اتصال دامنه', note: 'استفاده از آدرس شخصی سالن', icon: Globe2 },
      { href: '/#questions', title: 'پرسش‌های متداول', note: 'پاسخ‌های کوتاه برای شروع', icon: CircleHelp },
      {
        href: '/dashboard/support',
        title: 'پشتیبانی سالن',
        note: 'ارسال و پیگیری پیام در پنل',
        icon: Headphones,
      },
    ],
  },
]

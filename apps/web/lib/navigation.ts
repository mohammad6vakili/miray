import { features } from './content'

type MenuItem = { href: string; title: string; note: string; photo: string }
type MenuGroup = { title: string; items: MenuItem[] }

function product(id: string, note: string) {
  const feature = features.find((f) => f.id === id)!
  return { href: '/features/' + id, ...feature, photo: id, note }
}
export const products = [
  {
    title: 'مدیریت سالن',
    items: [
      product('booking', 'تقویم و رزرو آنلاین'),
      product('staff', 'شیفت‌ها و دسترسی تیم'),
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

export const teamContact = { href: '/contact', title: 'تماس با تیم میرای' }

export const resources: MenuGroup[] = [
  {
    title: 'برای تیم سالن',
    items: [
      {
        href: '/resources/checklist',
        title: 'چک‌لیست روزانه',
        note: 'از باز کردن سالن تا پایان شیفت',
        photo: 'checklist',
      },
      {
        href: '/resources/messages',
        title: 'متن‌های آمادهٔ پیام',
        note: 'یادآوری نوبت و پیگیری مشتری',
        photo: 'messages',
      },
      {
        href: '/blog',
        title: 'مجلهٔ میرای',
        note: 'تجربه‌ها و نکات مدیریت سالن',
        photo: 'magazine',
      },
      {
        href: '/pricing#guide',
        title: 'راهنمای انتخاب اشتراک',
        note: 'پیشنهاد پلن برای سالن شما',
        photo: 'plans',
      },
    ],
  },
  {
    title: 'راهنما و ارتباط',
    items: [
      { href: '/docs', title: 'راهنمای استفاده', note: 'شروع کار با پنل میرای', photo: 'guide' },
      {
        href: '/docs#domains',
        title: 'اتصال دامنه',
        note: 'استفاده از آدرس شخصی سالن',
        photo: 'domain',
      },
      {
        href: '/#questions',
        title: 'پرسش‌های متداول',
        note: 'پاسخ‌های کوتاه برای شروع',
        photo: 'questions',
      },
      {
        ...teamContact,
        note: 'ارسال سؤال یا پیشنهاد',
        photo: 'contact',
      },
    ],
  },
]

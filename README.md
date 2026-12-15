# Miray | میرای

نسخهٔ اول پلتفرم مدیریت سالن زیبایی. سایت عمومی، پنل مالک و مدیریت میرای در یک پروژهٔ Next.js قرار دارند و از API مستقل NestJS استفاده می‌کنند. زبان رابط فارسی و جهت آن راست به چپ است.

## اجرای محلی

پروژه با Node.js 24 و pnpm 10 اجرا می‌شود. در ریشهٔ ریپو، برای اولین اجرا با nvm و Corepack از دستورهای زیر استفاده کنید.

```sh
nvm use
corepack pnpm install --frozen-lockfile
corepack enable --install-directory ./node_modules/.bin pnpm
cp -n .env.example .env
corepack pnpm dev
```

اگر pnpm روی سیستم نصب است، `pnpm install --frozen-lockfile` و `pnpm dev` کافی است. شمارهٔ مدیر را در فایل `.env` ریشه تنظیم کنید و بعد از تغییر، سرور را از نو اجرا کنید.

| مسیر محلی | کاربرد |
| --- | --- |
| [سایت میرای](http://localhost:3000) | معرفی محصول، تعرفه‌ها، امکانات، وبلاگ، راهنما، تماس و مشاوره |
| [درخواست مشاوره](http://localhost:3000/consultation) | انتخاب زمان مناسب برای تماس تیم میرای و [پیگیری در پنل مدیریت](http://localhost:3000/admin?tab=consultations) |
| [چک‌لیست روزانه](http://localhost:3000/resources/checklist) | ثبت پیشرفت روی همین مرورگر و چاپ فهرست بدون نیاز به حساب |
| [متن‌های آمادهٔ پیام](http://localhost:3000/resources/messages) | شخصی‌سازی و کپی متن برای ارسال دستی به مشتری |
| [ثبت‌نام](http://localhost:3000/register) | ساخت حساب و سالن با شمارهٔ موبایل |
| [تماس با تیم میرای](http://localhost:3000/contact) | ارسال پیام بدون ورود و [پیگیری در پنل مدیریت](http://localhost:3000/admin?tab=tickets) |
| [پنل سالن](http://localhost:3000/dashboard) | تغییر سالن، اطلاعات، حساب، اشتراک و دامنه |
| [مدیریت میرای](http://localhost:3000/admin) | سالن‌ها، کاربران، تراکنش‌ها، مشاوره، دامنه و پیام‌ها |

برای آزمایش، با شماره‌ای مانند `09120000001` وارد شوید و کد `1234` را بزنید. برای دیدن پنل مدیریت، در یک پنجرهٔ خصوصی با مقدار `MIRAY_ADMIN_PHONE` وارد شوید. اگر این تنظیم خالی باشد هیچ کاربری مدیر نیست. کد تستی و پرداخت شبیه‌سازی‌شده مخصوص توسعه‌اند و در حالت production غیرفعال می‌شوند.

اگر آدرس سالن را `yas` انتخاب کنید، با [yas.localhost:3000](http://yas.localhost:3000) در Chrome می‌توانید ورود به همان سالن را بررسی کنید. هر میزبان نشست مجزا دارد و ورود با شمارهٔ مالک لازم است. در این مرحله آدرس سالن به پنل مالک می‌رسد. عملیات روزانهٔ سالن و سایت مشتری در مراحل بعد اضافه می‌شوند.

## معماری و داده

- `apps/web` صفحات عمومی و پنل‌ها را دارد. مرورگر به `/api` روی همان دامنه درخواست می‌زند. وب، میزبان درخواست را برای API روی پورت ۴۰۰۰ تعیین می‌کند.
- `apps/api` ورود، نشست‌ها، عضویت مالک، دامنه، اشتراک‌ها و مدیریت را اجرا می‌کند. API به آدرس محلی متصل می‌شود. تنها ورودی عمومی باید سرور وب باشد.
- `packages/contracts` مدل‌های مشترک و مشخصات سه پلن را نگه می‌دارد. قیمت‌ها به تومان هستند. تمدید از پایان اعتبار محاسبه می‌شود. تغییر پلن فوری است و ارزش مدت باقی‌مانده با نسبت قیمت قدیم به جدید به زمان پلن تازه تبدیل می‌شود.
- دیتابیس محلی PGlite در `apps/api/.data` باقی می‌ماند. برای PostgreSQL خارجی، `DATABASE_URL` باید به یک نقش عادی با امکان ساخت و تغییر جدول در اسکیمای برنامه اشاره کند. نقش دارای `SUPERUSER` یا `BYPASSRLS` پذیرفته نمی‌شود. مهاجرت‌های SQL با شروع API اجرا می‌شوند. کنترل مالکیت در API و سیاست‌های RLS برای سالن، پرداخت و پیام فعال‌اند.

## ورودی‌ها و مبالغ

در فرم‌ها از `Input` و `Textarea` در [Inputs.tsx](apps/web/components/Inputs.tsx) استفاده کنید. این کامپوننت‌ها رقم‌های تایپ‌شده، متن چسبانده‌شده، مقدار اولیه و متن راهنما را با ارقام فارسی نشان می‌دهند. برای دامنه و زیردامنه از `AddressInput` استفاده کنید تا آدرس با ارقام انگلیسی کپی شود. قبل از اعتبارسنجی یا ارسال شماره، کد ورود و آدرس به سرور، رقم‌ها را با `englishDigits` یکدست کنید.

برای مبلغ از `TomanInput` با برچسب «مبلغ (تومان)» استفاده کنید. مقدار `value` و خروجی `onValueChange` عدد صحیح به تومان است و فیلد خالی مقدار `null` دارد. با تعیین `name`، مقدار `FormData` هم بدون جداکننده و با ارقام انگلیسی تحویل داده می‌شود.

```tsx
function AmountField() {
  const [amount, setAmount] = useState<number | null>(null)
  return (
    <label>
      مبلغ (تومان)
      <TomanInput name="amount" value={amount} onValueChange={setAmount} />
    </label>
  )
}
```

واحد قیمت پلن، محاسبات اشتراک، دیتابیس و API تومان است. مبلغ پرداخت را سرور بر اساس پلن و مدت اشتراک محاسبه می‌کند. هنگام اتصال درگاه، فقط [sendGatewayPayment](apps/api/src/payment-gateway.ts) مبلغ را درست پیش از فراخوانی درگاه در ۱۰ ضرب می‌کند. برای نمونه، ۱٬۹۹۰٬۰۰۰ تومان در سوابق پرداخت ثبت می‌شود و درگاه ۱۹٬۹۰۰٬۰۰۰ ریال دریافت می‌کند.

## تأیید عملیات حساس

برای خروج از حساب از [LogoutButton](apps/web/components/LogoutButton.tsx) استفاده کنید. برای حذف، تغییر وضعیت و عملیات برگشت‌ناپذیر، بعد از اعتبارسنجی فرم [ConfirmDialog](apps/web/components/ConfirmDialog.tsx) را باز کنید. نام مورد و نتیجهٔ اقدام را در متن بنویسید و روی دکمه نام دقیق عملیات، مثل «حذف دامنه»، را بگذارید. درخواست فقط در `onConfirm` ارسال می‌شود. هنگام ارسال، `busy` را فعال کنید و با `onCancel` داده‌های فرم را نگه دارید. اگر کاربر همان عملیات را در پنجرهٔ بررسی اشتراک تأیید می‌کند، یک بار تأیید کافی است.

## محیط واقعی

دامنهٔ پیش‌فرض `getmiray.ir` است. رساندن ترافیک دامنهٔ اصلی، زیردامنه‌ها و دامنه‌های شخصی به وب با حفظ Host به DNS و TLS نیاز دارد. مدیر می‌تواند دستور تنظیم NS را در پنل همان سالن ثبت کند و پس از بررسی دستی مالکیت، DNS و گواهی، دامنه را تأیید کند. تأیید، مسیریابی در برنامه را فعال می‌کند. تهیهٔ سرور نام، تغییر DNS و صدور TLS خودکار نیست.

برای عرضهٔ عمومی، سرویس ارسال و اعتبارسنجی پیامک، تأیید مستقل پرداخت درگاه، تنظیم DNS و گواهی و PostgreSQL خارجی لازم است. این ریپو فعلاً نسخهٔ توسعه است. اطلاعات نمونه و متن معرفی قابلیت‌های آینده صرفاً برای نمایش محصول‌اند.

## بررسی

```sh
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
```

تست‌ها با دیتابیس موقت، جداسازی داده‌ها در سطح سطر و مسیر کامل ورود، ساخت سالن، پرداخت تکراری، تغییر اشتراک، دامنه، مشاوره و فرم تماس با ما را بررسی می‌کنند.

## تصویر پذیرش سالن

تصویر [پذیرش](apps/web/public/reception.webp) با ابزار داخلی ImageGen ساخته شده و در منوی منابع و پیش‌نمایش منشی هوشمند استفاده می‌شود.

<details>
<summary>متن ساخت تصویر</summary>

Editorial photograph for Miray’s salon reception guide. A poised Iranian salon receptionist in her early 30s, dark hair loosely tied back, small gold hoop earrings and an elegant burgundy long-sleeve blouse. She is smiling during a phone call, holding one simple black telephone handset to her ear and glancing toward a cream desktop monitor in front of her. Waist-up environmental portrait at a sunlit pale travertine reception counter. The warm upscale Tehran hair salon behind her has softly blurred arched mirrors, muted light oak and dried flowers. Warm soft daylight, candid expression, natural skin texture, refined print magazine color grading, subtle film grain. Landscape 3:2, subject centered slightly to the right, face in upper middle, a little space above head, keep the desk in the lower quarter. No text, no signage, no watermarks, no graphics.

</details>

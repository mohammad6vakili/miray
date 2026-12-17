'use client'

import { Input, Textarea } from '@/components/Inputs'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  Crown,
  Globe2,
  MessageSquareText,
  PencilLine,
  Store,
  Check,
  Copy,
} from 'lucide-react'
import { api, englishDigits, persianDigits, type Salon } from '@/lib/api'
import { validation } from '@/components/Controls'
import { useSmsBalance } from './sms/Balance'
import {
  date,
  dateTime,
  Dialog,
  domainLabel,
  handleFailure,
  useValidation,
  isActive,
  fa,
  Loading,
  planName,
  useDashboard,
} from './shared'
import s from './dashboard.module.css'
import h from './Home.module.css'

function EditSalon({ salon, close }: { salon: Salon; close: () => void }) {
  const { saveSalon } = useDashboard()
  const [busy, setBusy] = useState(false)
  const edit = useValidation({
    name: (value) => validation.required(value, 'نام سالن', 2),
    phone: (value) => {
      const phone = englishDigits(value)
        .replace(/[\s()-]/g, '')
        .replace(/^(?:\+98|0098)/, '0')
      return !value.trim() || /^0\d{10}$/.test(phone) ? '' : 'شماره تماس را با پیش‌شماره، در ۱۱ رقم بنویسید.'
    },
  })
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !edit.validate(event.currentTarget)) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    fields.phone = englishDigits(String(fields.phone))
    setBusy(true)
    try {
      saveSalon(await api<Salon>('/salons/' + salon.id, 'PATCH', fields))
      close()
    } catch (err) {
      handleFailure(err)
      setBusy(false)
    }
  }
  return (
    <Dialog title="ویرایش اطلاعات سالن" close={close} busy={busy}>
      <form noValidate onSubmit={submit} className={s.stack}>
        <label className={s.field}>
          نام سالن
          <Input
            required
            disabled={busy}
            {...edit.input('name')}
            minLength={2}
            maxLength={100}
            defaultValue={salon.name}
          />
          {edit.message('name')}
        </label>
        <label className={s.field}>
          تلفن سالن
          <Input
            {...edit.input('phone')}
            disabled={busy}
            type="tel"
            inputMode="tel"
            maxLength={30}
            dir="ltr"
            defaultValue={salon.phone}
            placeholder="۰۲۱۸۸۷۷۶۶۵۵"
          />
          {edit.message('phone')}
        </label>
        <label className={s.field}>
          شهر
          <Input
            name="city"
            disabled={busy}
            autoComplete="address-level2"
            maxLength={80}
            defaultValue={salon.city}
          />
        </label>
        <label className={s.field}>
          نشانی
          <Textarea
            name="address"
            disabled={busy}
            autoComplete="street-address"
            rows={2}
            maxLength={500}
            defaultValue={salon.address}
          />
        </label>
        <button disabled={busy} className={s.primary}>
          {busy ? 'در حال ذخیره…' : 'ذخیره تغییرات'}
        </button>
      </form>
    </Dialog>
  )
}

function Membership({ salon }: { salon: Salon }) {
  const active = isActive(salon)
  const next = salon.scheduled
  const title = salon.suspended
    ? 'دسترسی محدود است'
    : active
      ? 'پلن ' + planName(salon.plan)
      : salon.plan
        ? 'زمان تمدید اشتراک'
        : 'یک قدم تا شروع'
  const action = salon.suspended
    ? 'جزئیات اشتراک'
    : next
      ? 'مدیریت تغییر پلن'
      : salon.plan
        ? 'مدیریت و تمدید'
        : 'مشاهده پلن‌ها'
  return (
    <section className={h.banner}>
      <img src="/photos/miray-membership.webp" alt="" fetchPriority="high" width={1902} height={827} />
      <div className={h.copy}>
        <span className={h.kicker}>
          <Crown size={17} />
          اشتراک میرای
        </span>
        <h2>{title}</h2>
        <p>
          {salon.suspended
            ? 'وضعیت اشتراک سالن را بررسی کنید.'
            : salon.expiresAt
              ? (active ? 'اعتبار تا ' : 'پایان اعتبار در ') + date(salon.expiresAt)
              : 'برای فعال‌سازی سالن، پلن مناسب خود را انتخاب کنید.'}
        </p>
        {next && (
          <p>
            پلن {planName(next.plan)} از {dateTime(next.startsAt)}
          </p>
        )}
        <Link className={s.primary} href="/dashboard/subscription">
          {action} <ArrowLeft size={17} />
        </Link>
      </div>
    </section>
  )
}

function SmsCard({ salon }: { salon: Salon }) {
  const { account, retry } = useSmsBalance()
  return (
    <section className={h.card + ' ' + h.sms}>
      <h2>
        <span className={s.icon}>
          <MessageSquareText size={20} />
        </span>
        موجودی پیامک
      </h2>
      {retry ||
        (account ? (
          <div className={h.balance}>
            <span className={h.total}>
              <strong>{fa(account.total)}</strong> پیامک
            </span>
            <div className={h.meter} aria-hidden>
              {!!account.total && <span style={{ width: (account.free / account.total) * 100 + '%' }} />}
            </div>
            <div className={h.split}>
              <span>{fa(account.free)} رایگان</span>
              <span>{fa(account.paid)} خریداری‌شده</span>
            </div>
          </div>
        ) : (
          <Loading />
        ))}
      <Link className={h.action} href="/dashboard/sms">
        {salon.suspended ? 'مشاهده سوابق' : 'شارژ پیامک'} <ChevronLeft size={17} />
      </Link>
    </section>
  )
}

function AddressCard({ salon }: { salon: Salon }) {
  const [copied, setCopied] = useState(false)
  const [fallback, setFallback] = useState(false)
  const address = salon.slug + '.getmiray.ir'
  async function copy() {
    try {
      await navigator.clipboard.writeText('https://' + address)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setFallback(true)
    }
  }
  return (
    <section className={h.card + ' ' + h.domain}>
      <h2>
        <span className={s.icon}>
          <Globe2 size={20} />
        </span>
        دامنه سالن
      </h2>
      <div className={h.address}>
        <span className={s.subtle}>آدرس میرای</span>
        <button
          type="button"
          onClick={copy}
          aria-label={copied ? 'کپی شد' : 'کپی آدرس سالن'}
          aria-live="polite"
        >
          <bdi dir="ltr">{address}</bdi>
          {copied ? <Check size={16} /> : <Copy size={15} />}
        </button>
        {fallback && (
          <span role="status" className={s.subtle}>
            آدرس را انتخاب و کپی کنید.
          </span>
        )}
        <span className={s.subtle}>دامنه اختصاصی</span>
        <div>
          {salon.domain ? (
            <>
              <bdi dir="ltr">{salon.domain}</bdi> · {domainLabel(salon)}
            </>
          ) : (
            'متصل نشده'
          )}
        </div>
      </div>
      <Link className={h.action} href="/dashboard/domain">
        مدیریت دامنه <ChevronLeft size={17} />
      </Link>
    </section>
  )
}

const weekday = new Intl.DateTimeFormat('fa-IR', {
  weekday: 'long',
  timeZone: 'Asia/Tehran',
})

export default function Overview() {
  const { salon, user } = useDashboard()
  const [editing, setEditing] = useState(false)
  if (!salon) return null
  const name = user.name?.trim().split(/\s+/)[0]
  const now = new Date()
  return (
    <div className={h.home}>
      <header className={h.greeting}>
        <h1>{name ? 'سلام، ' + name : 'به میرای خوش آمدید'}</h1>
        <span>
          <CalendarDays size={17} />
          {weekday.format(now)}، {date(now.toISOString())}
        </span>
      </header>
      <Membership salon={salon} />
      <div className={h.cards}>
        <section className={h.card + ' ' + h.info}>
          <h2>
            <span className={s.icon}>
              <Store size={20} />
            </span>
            اطلاعات سالن
          </h2>
          <dl className={h.facts}>
            <div>
              <dt>نام سالن</dt>
              <dd>{salon.name}</dd>
            </div>
            <div>
              <dt>تلفن</dt>
              <dd>{salon.phone ? <bdi dir="ltr">{persianDigits(salon.phone)}</bdi> : 'ثبت نشده'}</dd>
            </div>
            <div>
              <dt>شهر</dt>
              <dd>{salon.city || 'ثبت نشده'}</dd>
            </div>
            <div>
              <dt>نشانی</dt>
              <dd>{salon.address || 'ثبت نشده'}</dd>
            </div>
          </dl>
          {!salon.suspended && (
            <button className={h.action} onClick={() => setEditing(true)}>
              ویرایش اطلاعات <PencilLine size={16} />
            </button>
          )}
        </section>
        <SmsCard salon={salon} />
        <AddressCard salon={salon} />
      </div>
      {editing && <EditSalon salon={salon} close={() => setEditing(false)} />}
    </div>
  )
}

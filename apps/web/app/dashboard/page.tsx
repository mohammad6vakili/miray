'use client'

import { StaffHome } from './staff/StaffHome'
import { ContactEditor } from './ContactEditor'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  Crown,
  Globe2,
  MessageSquareText,
  PencilLine,
  RefreshCw,
  Store,
  Wallet,
  Check,
  Copy,
} from 'lucide-react'
import { api, persianDigits, type Salon, type WalletBalance } from '@/lib/api'
import { useCopyAddress } from './domain/useCopyAddress'
import { useSmsBalance } from './sms/Balance'
import {
  date,
  dateTime,
  domainLabel,
  handleFailure,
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
  return (
    <ContactEditor
      salon={salon}
      close={close}
      busy={busy}
      save={async (fields) => {
        setBusy(true)
        try {
          saveSalon(await api<Salon>('/salons/' + salon.id, 'PATCH', fields))
          close()
        } catch (err) {
          handleFailure(err)
          setBusy(false)
        }
      }}
    />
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

function WalletCard({ salonId }: { salonId: string }) {
  const [balance, setBalance] = useState<WalletBalance | 'error' | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let request: AbortController | undefined
    async function load() {
      request?.abort()
      request = new AbortController()
      const { signal } = request
      setBalance(null)
      try {
        const next = await api<WalletBalance>(
          '/salons/' + salonId + '/wallet/balance',
          'GET',
          undefined,
          signal,
        )
        if (!signal.aborted) setBalance(next)
      } catch (err) {
        if (signal.aborted) return
        setBalance('error')
        handleFailure(err)
      }
    }
    load()
    window.addEventListener('focus', load)
    return () => {
      request?.abort()
      window.removeEventListener('focus', load)
    }
  }, [salonId, attempt])

  return (
    <section className={h.card + ' ' + h.wallet}>
      <h2>
        <span className={s.icon}>
          <Wallet size={20} />
        </span>
        کیف پول سالن
      </h2>
      <div className={h.funds} aria-live="polite">
        {balance === 'error' ? (
          <button className={s.textAction} onClick={() => setAttempt((value) => value + 1)}>
            <RefreshCw size={16} /> دریافت دوبارهٔ موجودی
          </button>
        ) : balance ? (
          <>
            <div>
              <span className={s.subtle}>قابل برداشت</span>
              <strong>{fa(balance.available)}</strong> تومان
            </div>
            {balance.held > 0 && (
              <div>
                <span className={s.subtle}>رزرو شده برای برداشت</span>
                <strong>{fa(balance.held)}</strong> تومان
              </div>
            )}
          </>
        ) : (
          <Loading />
        )}
      </div>
      <Link className={s.textAction} href="/dashboard/wallet">
        مشاهدهٔ کیف پول <ChevronLeft size={17} />
      </Link>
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
  const address = salon.slug + '.getmiray.ir'
  const { text, copied, fallback, copy } = useCopyAddress(address)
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
          <bdi dir="ltr" ref={text}>
            {address}
          </bdi>
          {copied ? <Check size={16} /> : <Copy size={15} />}
        </button>
        {fallback && (
          <span role="status" className={s.subtle}>
            آدرس را انتخاب و کپی کنید.
          </span>
        )}
        <span className={s.subtle}>دامنه اختصاصی</span>
        <div className={h.customAddress}>
          {salon.domain ? (
            <>
              <bdi dir="ltr">{salon.domain}</bdi>
              <span className={s.subtle}>{domainLabel(salon)}</span>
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
  if (salon.staff) return <StaffHome salon={salon} membership={salon.staff} />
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
      <WalletCard key={salon.id} salonId={salon.id} />
      <div className={h.cards}>
        <section className={h.card + ' ' + h.info}>
          <h2>
            <span className={s.icon}>
              <Store size={20} />
            </span>
            <Link href="/dashboard/settings" className={h.settings} aria-label="اطلاعات سالن و شعبه‌ها">
              اطلاعات سالن <ChevronLeft size={16} />
            </Link>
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

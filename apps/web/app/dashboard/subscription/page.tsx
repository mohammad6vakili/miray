'use client'

import { useSearchParams } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { Check, Crown, ReceiptText, RefreshCw } from 'lucide-react'
import { api, plans, type Payment, type Salon } from '@/lib/api'
import { Select } from '@/components/Controls'
import {
  date,
  Dialog,
  handleFailure,
  fa,
  isActive,
  Loading,
  Notice,
  PageTitle,
  planName,
  useDashboard,
} from '../shared'
import { useCollection } from '../useCollection'
import s from '../dashboard.module.css'

type Package = (typeof plans)[number]

function reviewNote(salon: Salon, plan: Package) {
  if (!isActive(salon)) return 'اعتبار اشتراک از امروز شروع می‌شود.'
  if (plan.id === salon.plan) return 'مدت جدید به زمان باقی‌مانده اشتراک اضافه می‌شود.'
  return 'پلن جدید بلافاصله جایگزین می‌شود. ارزش روزهای باقی‌مانده با نرخ پلن جدید به اعتبار شما اضافه می‌شود.'
}

function Checkout({
  salon,
  plan,
  close,
  success,
}: {
  salon: Salon
  plan: Package
  close: () => void
  success: (next: Salon) => void
}) {
  const [months, setMonths] = useState(1)
  const [busy, setBusy] = useState(false)
  const request = useRef('')
  const submitting = useRef(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    try {
      request.current ||= crypto.randomUUID()
      const result = await api<Salon>('/salons/' + salon.id + '/subscribe', 'POST', {
        plan: plan.id,
        months,
        requestId: request.current,
      })
      success(result)
    } catch (err) {
      handleFailure(err)
      submitting.current = false
      setBusy(false)
    }
  }
  return (
    <Dialog title="بررسی اشتراک" close={close} busy={busy}>
      <form noValidate className={s.stack} onSubmit={submit}>
        <div className={s.review}>
          <div>
            <span>سالن</span>
            <strong>{salon.name}</strong>
          </div>
          <div>
            <span>اشتراک</span>
            <strong>{plan.name}</strong>
          </div>
          <div>
            <span>مبلغ ماهانه</span>
            <strong>{fa(plan.price)} تومان</strong>
          </div>
        </div>
        <div className={s.field}>
          مدت اشتراک
          <Select
            label="مدت اشتراک"
            value={String(months)}
            options={[1, 3, 6, 12].map((n) => ({ value: String(n), label: fa(n) + ' ماه' }))}
            onChange={(value) => {
              setMonths(Number(value))
              request.current = ''
            }}
            disabled={busy}
          />
        </div>
        <p>
          {reviewNote(salon, plan)}{' '}
          {plan.id === 'base' && salon.domain && 'در پلن پایه، دامنه اختصاصی غیرفعال می‌شود.'}
        </p>
        <div className={s.review}>
          <div>
            <span>ارزش اشتراک</span>
            <strong>{fa(plan.price * months)} تومان</strong>
          </div>
          <div>
            <b>قابل پرداخت</b>
            <strong>۰ تومان</strong>
          </div>
        </div>
        <Notice>اشتراک بدون برداشت وجه فعال می‌شود.</Notice>
        <div className={s.actions}>
          <button className={s.primary + ' ' + s.grow} disabled={busy}>
            {busy ? 'در حال ثبت…' : 'تأیید و فعال‌سازی'}
          </button>
          <button type="button" className={s.secondary} onClick={close} disabled={busy}>
            انصراف
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function History({ salonId }: { salonId: string }) {
  const { items, error, reload } = useCollection<Payment>('/salons/' + salonId + '/payments')
  return (
    <section className={s.panel}>
      <div className={s.sectionHead}>
        <span className={s.icon}>
          <ReceiptText size={20} />
        </span>
        <h2>سوابق اشتراک</h2>
      </div>
      {error && (
        <>
          <Notice kind="error">{error}</Notice>
          <button className={s.textAction} onClick={reload}>
            <RefreshCw size={15} />
            تلاش دوباره
          </button>
        </>
      )}
      {!items && !error && <Loading />}
      {items?.length === 0 && <p>هنوز اشتراکی برای این سالن ثبت نشده است.</p>}
      {items?.map((item) => (
        <div className={s.payment} key={item.id}>
          <div>
            <strong>
              پلن {planName(item.plan)} · {fa(item.months)} ماه
            </strong>
            <time className={s.subtle} dateTime={item.createdAt}>
              {date(item.createdAt)}
            </time>
          </div>
          <div>
            <strong>{item.source === 'admin' ? 'ثبت توسط میرآی' : 'فعال‌سازی بدون برداشت وجه'}</strong>
            {item.amount > 0 && <span className={s.subtle}>ارزش اشتراک {fa(item.amount)} تومان</span>}
          </div>
        </div>
      ))}
    </section>
  )
}

export default function Subscription() {
  const { salon, saveSalon } = useDashboard()
  const selected = useSearchParams().get('plan')
  const [checkout, setCheckout] = useState<Package | null>(null)
  const [revision, setRevision] = useState(0)

  if (!salon) return null
  const active = isActive(salon)
  const highlighted = revision ? salon.plan : selected || salon.plan

  return (
    <>
      <PageTitle title="اشتراک و تمدید" description={salon.name} />
      <div className={s.stack}>
        {revision > 0 && (
          <Notice kind="success">
            اشتراک {planName(salon.plan)} تا {date(salon.expiresAt!)} فعال شد.
          </Notice>
        )}
        {salon.plan && (
          <section className={s.panel + ' ' + s.current}>
            <div className={s.row}>
              <span className={s.icon + ' ' + s.rose}>
                <Crown size={23} />
              </span>
              <div>
                <h2>پلن {planName(salon.plan)}</h2>
                {salon.expiresAt && (
                  <p>
                    {active ? 'اعتبار تا ' : 'پایان اعتبار در '}
                    {date(salon.expiresAt)}
                  </p>
                )}
              </div>
            </div>
            <span className={s.badge + (active ? ' ' + s.active : '')}>
              {salon.suspended ? 'محدود' : active ? 'فعال' : 'پایان‌یافته'}
            </span>
          </section>
        )}
        {!salon.suspended && (
          <section className={s.plans}>
            {plans.map((plan) => {
              const current = salon.plan === plan.id
              return (
                <div
                  className={s.panel + ' ' + s.plan + (highlighted === plan.id ? ' ' + s.chosen : '')}
                  key={plan.id}
                >
                  <h2>{plan.name}</h2>
                  <p>
                    <strong>{fa(plan.price)}</strong> تومان در ماه
                  </p>
                  <ul>
                    <li>
                      <Check size={17} />
                      {plan.providers ? 'تا ' + fa(plan.providers) + ' خدمت‌دهنده' : 'خدمت‌دهنده نامحدود'}
                    </li>
                    <li>
                      <Check size={17} />
                      {plan.branches ? fa(plan.branches) + ' شعبه' : 'شعبه نامحدود'}
                    </li>
                    <li>
                      <Check size={17} />
                      {plan.id === 'base' ? 'آدرس رایگان میرآی' : 'اتصال دامنه اختصاصی'}
                    </li>
                  </ul>
                  <button
                    className={
                      highlighted === plan.id || (!highlighted && plan.id === 'pro') ? s.primary : s.secondary
                    }
                    onClick={() => setCheckout(plan)}
                  >
                    {current ? 'تمدید اشتراک' : active ? 'تغییر به ' + plan.name : 'انتخاب ' + plan.name}
                  </button>
                </div>
              )
            })}
          </section>
        )}
        <History key={revision} salonId={salon.id} />
      </div>
      {checkout && (
        <Checkout
          salon={salon}
          plan={checkout}
          close={() => setCheckout(null)}
          success={(next) => {
            saveSalon(next)
            setCheckout(null)
            setRevision((x) => x + 1)
            window.scrollTo(0, 0)
          }}
        />
      )}
    </>
  )
}

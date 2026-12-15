'use client'

import { Input, Textarea } from '@/components/Inputs'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ArrowLeft, ChevronLeft, Crown, Globe2, PencilLine, Plus, Store } from 'lucide-react'
import { api, englishDigits, persianDigits, type Salon } from '@/lib/api'
import { validation } from '@/components/Controls'
import { SmsWidget } from './sms/Balance'
import {
  date,
  dateTime,
  Dialog,
  domainLabel,
  handleFailure,
  useValidation,
  isActive,
  PageTitle,
  planName,
  useDashboard,
} from './shared'
import s from './dashboard.module.css'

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

export default function Overview() {
  const { salon, tenantId } = useDashboard()
  const [editing, setEditing] = useState(false)
  if (!salon) return null
  const active = isActive(salon)
  return (
    <>
      <PageTitle title={salon.name} description="اطلاعات و اشتراک سالن شما در میرای">
        {!tenantId && (
          <Link className={s.secondary} href="/dashboard/new">
            <Plus size={18} />
            افزودن سالن
          </Link>
        )}
      </PageTitle>
      <div className={s.stack}>
        <section className={s.hero}>
          <div>
            <div className={s.row}>
              <Crown size={20} /> اشتراک میرای
            </div>
            <h2>{salon.plan ? 'پلن ' + planName(salon.plan) : 'انتخاب اشتراک'}</h2>
            <p>
              {salon.suspended
                ? 'دسترسی این سالن موقتاً محدود است.'
                : salon.expiresAt
                  ? (active ? 'اعتبار تا ' : 'پایان اعتبار در ') + date(salon.expiresAt)
                  : 'برای فعال‌سازی سالن یک پلن انتخاب کنید.'}
            </p>
            {salon.scheduled && (
              <p>
                پلن {planName(salon.scheduled.plan)} از {dateTime(salon.scheduled.startsAt)}
              </p>
            )}
            <Link className={s.primary} href="/dashboard/subscription">
              {salon.scheduled
                ? 'مدیریت تغییر پلن'
                : salon.suspended
                  ? 'جزئیات اشتراک'
                  : salon.plan
                    ? 'مدیریت و تمدید'
                    : 'مشاهده پلن‌ها'}{' '}
              <ArrowLeft size={18} />
            </Link>
          </div>
          <div aria-hidden className={s.monogram} />
        </section>
        <SmsWidget salon={salon} />
        <div className={s.grid}>
          <section className={s.panel}>
            <div className={s.between}>
              <div className={s.row}>
                <span className={s.icon + ' ' + s.rose}>
                  <Store size={21} />
                </span>
                <h2>اطلاعات سالن</h2>
              </div>
              {!salon.suspended && (
                <button className={s.textAction} onClick={() => setEditing(true)}>
                  <PencilLine size={17} /> ویرایش
                </button>
              )}
            </div>
            <dl className={s.details}>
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
          </section>
          <section className={s.panel}>
            <div className={s.between}>
              <div className={s.row}>
                <span className={s.icon + ' ' + s.violet}>
                  <Globe2 size={22} />
                </span>
                <h2>دامنه سالن</h2>
              </div>
              <Link href="/dashboard/domain" className={s.textAction}>
                مدیریت <ChevronLeft size={17} />
              </Link>
            </div>
            <dl className={s.details}>
              <div>
                <dt>آدرس میرای</dt>
                <dd>
                  <bdi dir="ltr">{salon.slug}.getmiray.ir</bdi>
                </dd>
              </div>
              <div>
                <dt>دامنه اختصاصی</dt>
                <dd>{salon.domain ? <bdi dir="ltr">{salon.domain}</bdi> : 'ثبت نشده'}</dd>
              </div>
              {salon.domain && (
                <div>
                  <dt>وضعیت اتصال</dt>
                  <dd>{domainLabel(salon)}</dd>
                </div>
              )}
            </dl>
          </section>
        </div>
      </div>
      {editing && <EditSalon salon={salon} close={() => setEditing(false)} />}
    </>
  )
}

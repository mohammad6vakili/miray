'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ArrowLeft, ChevronLeft, Crown, Globe2, Headset, PencilLine, Plus, Store } from 'lucide-react'
import { api, type Salon } from '@/lib/api'
import {
  date,
  Dialog,
  domainLabel,
  errorMessage,
  isActive,
  Notice,
  PageTitle,
  planName,
  useDashboard,
} from './shared'
import s from './dashboard.module.css'

function EditSalon({ salon, close }: { salon: Salon; close: () => void }) {
  const { saveSalon } = useDashboard()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (String(fields.name).trim().length < 2) return setError('نام سالن را کامل بنویسید.')
    setBusy(true)
    setError('')
    try {
      saveSalon(await api<Salon>('/salons/' + salon.id, 'PATCH', fields))
      close()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }
  return (
    <Dialog title="ویرایش اطلاعات سالن" close={close} busy={busy}>
      <form onSubmit={submit} className={s.stack}>
        <label className={s.field}>
          نام سالن
          <input required name="name" minLength={2} maxLength={100} defaultValue={salon.name} />
        </label>
        <label className={s.field}>
          تلفن سالن
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            maxLength={30}
            dir="ltr"
            defaultValue={salon.phone}
            placeholder="02112345678"
          />
        </label>
        <label className={s.field}>
          شهر
          <input name="city" maxLength={80} defaultValue={salon.city} />
        </label>
        <label className={s.field}>
          نشانی
          <textarea name="address" rows={2} maxLength={500} defaultValue={salon.address} />
        </label>
        <Notice kind="error">{error}</Notice>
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
            <Link className={s.primary} href="/dashboard/subscription">
              {salon.suspended ? 'جزئیات اشتراک' : salon.plan ? 'مدیریت و تمدید' : 'مشاهده پلن‌ها'}{' '}
              <ArrowLeft size={18} />
            </Link>
          </div>
          <div aria-hidden className={s.petal}>
            {Array.from({ length: 9 }, (_, index) => (
              <i key={index} style={{ transform: 'rotate(' + index * 40 + 'deg)' }} />
            ))}
          </div>
        </section>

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
                <dd>
                  <bdi>{salon.phone || 'ثبت نشده'}</bdi>
                </dd>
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
          <div className={s.stack}>
            <Link href="/dashboard/domain" className={s.panel + ' ' + s.shortcut}>
              <div className={s.row}>
                <span className={s.icon + ' ' + s.violet}>
                  <Globe2 size={22} />
                </span>
                <div className={s.grow}>
                  <h2>دامنه سالن</h2>
                  <p dir="ltr">{salon.domain || salon.slug + '.getmiray.ir'}</p>
                  {salon.domain && <small className={s.subtle}>{domainLabel(salon)}</small>}
                </div>
                <ChevronLeft size={21} />
              </div>
            </Link>
            <Link href="/dashboard/support" className={s.panel + ' ' + s.shortcut}>
              <div className={s.row}>
                <span className={s.icon + ' ' + s.mint}>
                  <Headset size={22} />
                </span>
                <div className={s.grow}>
                  <h2>پشتیبانی میرای</h2>
                  <p>سؤالی دارید؟ برایمان پیام بفرستید.</p>
                </div>
                <ChevronLeft size={21} />
              </div>
            </Link>
          </div>
        </div>
      </div>
      {editing && <EditSalon salon={salon} close={() => setEditing(false)} />}
    </>
  )
}

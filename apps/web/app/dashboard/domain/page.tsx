'use client'

import { AddressInput } from '@/components/Inputs'
import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import { Check, Copy, Globe2, Link2, RefreshCw } from 'lucide-react'
import { api, englishDigits, type Salon } from '@/lib/api'
import {
  Dialog,
  domainLabel,
  handleFailure,
  useValidation,
  isActive,
  Notice,
  PageTitle,
  useDashboard,
} from '../shared'
import s from '../dashboard.module.css'

function CopyAddress({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  const [fallback, setFallback] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText('https://' + value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      input.current?.select()
      setFallback(true)
    }
  }
  return (
    <>
      <div className={s.copy}>
        <AddressInput aria-label="آدرس سالن" ref={input} value={value} readOnly />
        <button type="button" className={s.secondary} onClick={copy} aria-live="polite">
          {copied ? (
            <>
              <Check size={17} /> کپی شد
            </>
          ) : (
            <>
              <Copy size={17} />
              کپی
            </>
          )}
        </button>
      </div>
      {fallback && (
        <span role="status" className={s.subtle}>
          آدرس را انتخاب و کپی کنید.
        </span>
      )}
    </>
  )
}

function checkDomain(value: string) {
  const host = englishDigits(value)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '')
  if (!host) return 'آدرس دامنه را وارد کنید.'
  const labels = host.split('.')
  if (
    host.length > 253 ||
    labels.length < 2 ||
    !/^[a-z]{2,63}$/.test(labels.at(-1)!) ||
    labels.some((label) => !/^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/.test(label))
  )
    return 'آدرس دامنه را مانند example.com و بدون مسیر بنویسید.'
  if (host === 'getmiray.ir' || host.endsWith('.getmiray.ir') || host.endsWith('.localhost'))
    return 'دامنه شخصی‌تان را وارد کنید.'
  return ''
}

export default function Domain() {
  const { salon, saveSalon, refresh } = useDashboard()
  const [domain, setDomain] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const fields = useValidation({ domain: checkDomain })
  const [success, setSuccess] = useState('')
  if (!salon) return null
  const allowed = isActive(salon) && salon.plan !== 'base'
  const connected = salon.domainStatus === 'active' && allowed
  const path = '/salons/' + salon.id + '/domain'
  const removeLabel = salon.domainStatus === 'pending' ? 'لغو درخواست' : 'حذف دامنه'

  async function checkStatus() {
    setRefreshing(true)
    setSuccess('')
    try {
      await refresh()
    } catch (err) {
      handleFailure(err)
    } finally {
      setRefreshing(false)
    }
  }

  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || (!removing && !fields.validate(event.currentTarget))) return
    setSuccess('')
    setBusy(true)
    try {
      const next = await api<Salon>(
        path,
        removing ? 'DELETE' : 'POST',
        removing ? undefined : { domain: domain.trim() },
      )
      saveSalon(next)
      setDomain('')
      setSuccess(removing ? 'دامنه از این سالن حذف شد.' : 'درخواست شما برای بررسی ثبت شد.')
      setRemoving(false)
    } catch (err) {
      handleFailure(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={s.narrow}>
      <PageTitle title="دامنه سالن" description="آدرس اینترنتی سالن خود را مدیریت کنید." />
      <div className={s.stack}>
        <section className={s.panel}>
          <div className={s.sectionHead}>
            <span className={s.icon + ' ' + s.violet}>
              <Link2 size={22} />
            </span>
            <h2>آدرس رایگان میرای</h2>
          </div>
          <CopyAddress value={salon.slug + '.getmiray.ir'} />
        </section>
        <section className={s.panel + ' ' + s.stack}>
          <div className={s.row}>
            <span className={s.icon + ' ' + s.rose}>
              <Globe2 size={21} />
            </span>
            <h2>دامنه اختصاصی</h2>
          </div>
          <Notice kind="success">{success}</Notice>
          {salon.domain && (
            <>
              <div className={s.domainName}>
                <strong dir="ltr">{salon.domain}</strong>
                <span className={s.badge + (connected ? ' ' + s.active : '')}>{domainLabel(salon)}</span>
              </div>
              {salon.domainStatus === 'pending' && (
                <div>
                  <p>
                    {salon.domainNote
                      ? 'راهنمای اتصال را در ادامه بخوانید. پس از بررسی نهایی، وضعیت دامنه به‌روز می‌شود.'
                      : 'تیم میرای دامنه را بررسی می‌کند. تا دریافت راهنمای اتصال، تنظیمات دامنه را تغییر ندهید.'}
                  </p>
                  <button className={s.textAction} disabled={refreshing} onClick={checkStatus}>
                    <RefreshCw size={16} /> بررسی وضعیت
                  </button>
                </div>
              )}
              {salon.domainNote && (
                <Notice>
                  پیام میرای
                  <br />
                  <span className={s.note}>{salon.domainNote}</span>
                </Notice>
              )}
              {salon.domainStatus === 'rejected' && allowed && <p>آدرس درست را دوباره وارد کنید.</p>}
            </>
          )}
          {!allowed && !salon.suspended && (
            <div>
              <p>برای استفاده از دامنه اختصاصی، اشتراک حرفه‌ای یا بی‌نهایت را فعال کنید.</p>
              <Link className={s.textAction} href="/dashboard/subscription?plan=pro">
                مشاهده اشتراک‌ها
              </Link>
            </div>
          )}
          {allowed && (!salon.domain || salon.domainStatus === 'rejected') && (
            <form noValidate onSubmit={update} className={s.stack}>
              <p>
                اگر قبلاً دامنه خریده‌اید، آدرس آن را ثبت کنید. تیم میرای پس از بررسی، راهنمای تنظیم نام‌سرورها
                (NS) را در اختیارتان می‌گذارد.
              </p>
              <label className={s.field}>
                آدرس دامنه
                <AddressInput
                  {...fields.input('domain')}
                  required
                  placeholder="دامنه به انگلیسی"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={253}
                  value={domain}
                  disabled={busy}
                  onChange={(event) => setDomain(englishDigits(event.target.value))}
                />
                {fields.message('domain')}
              </label>
              <div>
                <button className={s.primary} disabled={busy}>
                  {busy ? 'در حال ثبت…' : 'ثبت درخواست اتصال'}
                </button>
              </div>
            </form>
          )}
          {salon.domain && !salon.suspended && (
            <div className={s.between}>
              <Link href="/dashboard/support" className={s.textAction}>
                تماس با پشتیبانی
              </Link>
              <button
                className={s.danger}
                onClick={() => {
                  setRemoving(true)
                }}
              >
                {removeLabel}
              </button>
            </div>
          )}
        </section>
      </div>
      {removing && (
        <Dialog title={removeLabel} close={() => setRemoving(false)} busy={busy}>
          <form noValidate onSubmit={update} className={s.stack}>
            <p>
              دامنه <bdi>{salon.domain}</bdi> از این سالن حذف می‌شود. آدرس رایگان میرای باقی می‌ماند.
            </p>
            <div className={s.actions}>
              <button className={s.danger} disabled={busy}>
                {removeLabel}
              </button>
              <button
                type="button"
                className={s.secondary}
                onClick={() => setRemoving(false)}
                disabled={busy}
              >
                انصراف
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  )
}

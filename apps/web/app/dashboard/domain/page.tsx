'use client'

import { platformSiteLink } from '@/lib/salon-routes'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError } from '@/components/Controls'
import { AddressInput } from '@/components/Inputs'
import { Skeleton } from '@/components/Skeleton'
import Link from 'next/link'
import { useId, useRef, useState, type FormEvent } from 'react'
import { ArrowUpLeft, Check, Copy, Globe2, Link2, RefreshCw, Trash2, CircleX } from 'lucide-react'
import {
  api,
  ApiError,
  dismissToast,
  englishDigits,
  hasFeature,
  includesFeature,
  type Salon,
} from '@/lib/api'
import {
  dateTime,
  domainLabel,
  handleFailure,
  useValidation,
  Notice,
  PageTitle,
  useDashboard,
} from '../shared'
import s from '../dashboard.module.css'
import c from './Domain.module.css'
import { useCopyAddress } from './useCopyAddress'

function CopyAddress({ value }: { value: string }) {
  const { text, copied, fallback, copy } = useCopyAddress(value)
  return (
    <>
      <div className={s.copy}>
        <bdi className={c.address} dir="ltr" ref={text}>
          {value}
        </bdi>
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

function domainName(value: string) {
  return englishDigits(value)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '')
}

function checkDomain(value: string) {
  const host = domainName(value)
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

type DomainAction =
  | { kind: 'request'; domain: string }
  | { kind: 'remove'; domain: string; domainStatus: Salon['domainStatus'] }

export default function Domain() {
  const { salon, saveSalon, refresh, workspaceOrigin } = useDashboard()
  const [domain, setDomain] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [action, setAction] = useState<DomainAction>()
  const [busy, setBusy] = useState(false)
  const fields = useValidation({ domain: checkDomain })
  const domainField = fields.input('domain')
  const domainInput = useRef<HTMLInputElement>(null)
  const domainErrorId = useId()
  const [domainError, setDomainError] = useState('')
  const [success, setSuccess] = useState('')
  if (!salon) return null
  const allowed = hasFeature(salon, 'domain')
  const connected = salon.domainStatus === 'active' && allowed
  const path = '/salons/' + salon.id + '/domain'
  const mirayOrigin = workspaceOrigin ?? 'https://' + salon.slug + '.getmiray.ir'
  const mirayAddress = new URL(mirayOrigin).host
  const removingCurrentHost =
    action?.kind === 'remove' && window.location.hostname.replace(/\.$/, '') === action.domain
  const pending = (action?.kind === 'remove' ? action.domainStatus : salon.domainStatus) === 'pending'
  const removeLabel = pending ? 'لغو درخواست' : 'حذف دامنه'

  async function checkStatus() {
    setRefreshing(true)
    setSuccess('')
    try {
      await refresh()
      setSuccess('وضعیت دامنه به‌روز شد.')
    } catch (err) {
      handleFailure(err)
    } finally {
      setRefreshing(false)
    }
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!busy && !domainError && fields.validate(event.currentTarget))
      setAction({ kind: 'request', domain: domainName(domain) })
  }

  async function update() {
    if (busy || !action) return
    const { kind, ...details } = action
    const removing = kind === 'remove'
    setSuccess('')
    setBusy(true)
    try {
      const next = await api<Salon>(path, removing ? 'DELETE' : 'POST', details)
      // The current domain can no longer resolve this tenant after removal.
      if (removingCurrentHost) {
        window.location.replace(mirayOrigin + '/login')
        return
      }
      saveSalon(next)
      setDomain('')
      setSuccess(
        removing
          ? pending
            ? 'درخواست اتصال لغو شد.'
            : 'دامنه از این سالن حذف شد.'
          : 'درخواست شما برای بررسی ثبت شد.',
      )
      setAction(undefined)
    } catch (err) {
      handleFailure(err)
      if (err instanceof ApiError && [400, 403, 409].includes(err.status)) {
        setAction(undefined)
        if (!removing && err.status !== 403) {
          setDomainError(err.message)
          requestAnimationFrame(() => domainInput.current?.focus())
        } else {
          await refresh().catch(handleFailure)
        }
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={s.narrow}>
      <PageTitle title="دامنه سالن">
        <Link
          href={platformSiteLink('/docs#domains', workspaceOrigin)}
          className={s.textAction}
          target="_blank"
          rel="noopener"
        >
          راهنمای اتصال <ArrowUpLeft size={16} />
        </Link>
      </PageTitle>
      <div className={s.stack}>
        <section className={s.panel}>
          <div className={s.sectionHead}>
            <span className={s.icon + ' ' + s.violet}>
              <Link2 size={22} />
            </span>
            <h2>آدرس رایگان میرای</h2>
          </div>
          <CopyAddress value={mirayAddress} />
        </section>
        <section className={s.panel + ' ' + s.stack + ' ' + s.customDomain}>
          <div className={s.row}>
            <span className={s.icon + ' ' + s.rose}>
              <Globe2 size={21} />
            </span>
            <h2>دامنه اختصاصی</h2>
          </div>
          {!salon.domain && !salon.suspended && (
            <div className={s.domainPreview}>
              <img src="/photos/site.webp" alt="" width={750} height={500} />
              <div>
                <strong>آدرس دلخواه سالن شما</strong>
                <p>با اتصال دامنه، مشتریان نام سایت خودتان را در مرورگر می‌بینند.</p>
              </div>
            </div>
          )}
          <Notice kind="success">{success}</Notice>
          {allowed && salon.scheduled && !includesFeature(salon.scheduled.plan, 'domain') && (
            <Notice>
              از {dateTime(salon.scheduled.startsAt)} با شروع پلن بعدی، اتصال دامنهٔ اختصاصی غیرفعال می‌شود.
              آدرس رایگان میرای برقرار می‌ماند.{' '}
              <Link className={s.textAction} href="/dashboard/subscription">
                مدیریت تغییر پلن
              </Link>
            </Notice>
          )}
          {salon.domain && (
            <>
              <div className={s.domainName}>
                <strong dir="ltr">{salon.domain}</strong>
                <span className={s.badge + (connected ? ' ' + s.active : '')}>{domainLabel(salon)}</span>
              </div>
              {allowed && salon.domainStatus === 'pending' && (
                <div>
                  <p>
                    {salon.domainNote
                      ? 'راهنمای اتصال را در ادامه بخوانید. پس از بررسی نهایی، وضعیت دامنه به‌روز می‌شود.'
                      : 'تیم میرای دامنه را بررسی می‌کند. تا دریافت راهنمای اتصال، تنظیمات دامنه را تغییر ندهید.'}
                  </p>
                  <button
                    className={s.textAction}
                    disabled={refreshing}
                    onClick={checkStatus}
                    aria-busy={refreshing}
                    aria-label="بررسی وضعیت"
                  >
                    <RefreshCw size={16} aria-hidden />
                    {refreshing ? <Skeleton width={82} height={13} /> : 'بررسی وضعیت'}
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
            <form noValidate onSubmit={review} className={s.stack}>
              <label className={s.field}>
                آدرس دامنه
                <AddressInput
                  {...domainField}
                  ref={domainInput}
                  aria-invalid={!!domainError || domainField['aria-invalid']}
                  aria-describedby={domainError ? domainErrorId : domainField['aria-describedby']}
                  required
                  placeholder="دامنه به انگلیسی"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={270}
                  value={domain}
                  disabled={busy}
                  onChange={(event) => {
                    if (domainError) {
                      setDomainError('')
                      dismissToast()
                    }
                    setDomain(englishDigits(event.target.value))
                  }}
                />
                {fields.message('domain')}
                <FieldError id={domainErrorId} message={domainError} />
              </label>
              <span className={s.subtle}>
                دامنه‌ای را که خریده‌اید وارد کنید. بعد از بررسی، تیم میرای راهنمای تنظیم نام‌سرورها (NS) را
                برایتان می‌فرستد.
              </span>
              <div>
                <button className={s.primary} disabled={busy}>
                  {busy ? 'در حال ثبت…' : 'ثبت درخواست اتصال'}
                </button>
              </div>
            </form>
          )}
          {salon.domain && !salon.suspended && (
            <div>
              <button
                className={s.danger}
                disabled={busy || refreshing}
                onClick={() => {
                  if (salon.domain)
                    setAction({ kind: 'remove', domain: salon.domain, domainStatus: salon.domainStatus })
                }}
              >
                {pending ? <CircleX size={17} /> : <Trash2 size={17} />}
                {removeLabel}
              </button>
            </div>
          )}
        </section>
      </div>
      {action?.kind === 'request' && (
        <ConfirmDialog
          title="درخواست اتصال دامنه"
          icon={Globe2}
          description={
            <>
              درخواست اتصال این دامنه به «{salon.name}» برای بررسی به تیم میرای فرستاده می‌شود.
              {salon.domainStatus === 'rejected' && ' این درخواست جایگزین درخواست قبلی خواهد شد.'}
            </>
          }
          preview={<bdi dir="ltr">{action.domain}</bdi>}
          confirmLabel="ثبت درخواست"
          onCancel={() => setAction(undefined)}
          onConfirm={update}
          busy={busy}
        />
      )}
      {action?.kind === 'remove' && (
        <ConfirmDialog
          title={pending ? 'لغو درخواست اتصال' : removeLabel}
          icon={pending ? CircleX : Trash2}
          danger
          description={
            <>
              {pending ? 'بررسی درخواست اتصال این دامنه متوقف می‌شود.' : 'این دامنه از سالن شما حذف می‌شود.'}{' '}
              {removingCurrentHost ? (
                <>
                  برای ادامه، در آدرس <bdi dir="ltr">{mirayAddress}</bdi> دوباره وارد حساب شوید.
                </>
              ) : (
                'آدرس رایگان میرای همچنان در دسترس است.'
              )}
            </>
          }
          preview={<bdi dir="ltr">{action.domain}</bdi>}
          confirmLabel={removeLabel}
          onCancel={() => setAction(undefined)}
          onConfirm={update}
          busy={busy}
        />
      )}
    </div>
  )
}

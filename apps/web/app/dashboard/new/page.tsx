'use client'

import { AppVersion } from '@/components/AppVersion'
import { AddressInput, Input } from '@/components/Inputs'
import { BackLink } from '@/components/BackLink'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, CircleAlert, CircleCheck, LoaderCircle, Store } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import {
  api,
  ApiError,
  dismissToast,
  englishDigits,
  formatNumber,
  fullNameError,
  normalizeFullName,
  persianDigits,
  periods,
  plans,
  salonSlugPattern,
  type Salon,
  type SlugAvailability,
} from '@/lib/api'
import { validation } from '@/components/Controls'
import { handleFailure, useValidation, useDashboard } from '../shared'
import s from '../dashboard.module.css'

type AddressStatus = SlugAvailability['status'] | 'checking' | 'invalid' | 'failed'
const messages: Record<AddressStatus, string> = {
  checking: 'در حال بررسی آدرس…',
  available: 'این آدرس در دسترس است.',
  taken: 'این آدرس قبلاً توسط سالن دیگری ثبت شده است.',
  reserved: 'این آدرس برای میرای رزرو شده است. آدرس دیگری انتخاب کنید.',
  invalid: 'از ۳ تا ۴۰ حرف انگلیسی یا عدد استفاده کنید. خط تیره فقط در وسط آدرس مجاز است.',
  failed: 'بررسی آدرس انجام نشد.',
}

function normalizeSlug(value: string) {
  return englishDigits(value).trim().toLowerCase()
}

export default function CreateSalon() {
  const { salon, user, saveSalon, saveName, refresh } = useDashboard()
  const [ownerDraft, setOwnerDraft] = useState<string>()
  const ownerName = ownerDraft ?? user.name ?? ''
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [check, setCheck] = useState<{ slug: string; status: AddressStatus }>()
  const [retry, setRetry] = useState(0)
  const [reviewing, setReviewing] = useState(false)
  const [saving, setSaving] = useState(false)
  const fields = useValidation({
    ownerName: fullNameError,
    name: (value) => validation.required(value, 'نام سالن', 2),
    slug: (value) =>
      !value
        ? 'آدرس اینترنتی سالن را بنویسید.'
        : salonSlugPattern.test(normalizeSlug(value))
          ? ''
          : messages.invalid,
  })
  const ownerInput = fields.input('ownerName')
  const slugInput = fields.input('slug')
  const status = check?.slug === slug ? check.status : undefined
  const invalid =
    slugInput['aria-invalid'] || status === 'invalid' || status === 'taken' || status === 'reserved'
  const query = useSearchParams()
  const plan = plans.find((p) => p.id === query.get('plan'))
  const months = periods.find((m) => String(m) === query.get('months')) ?? periods[0]

  useEffect(() => {
    if (!slug) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      if (!salonSlugPattern.test(slug)) {
        setCheck({ slug, status: 'invalid' })
        return
      }
      setCheck({ slug, status: 'checking' })
      try {
        const result = await api<SlugAvailability>(
          '/salons/availability/' + slug,
          'GET',
          undefined,
          controller.signal,
        )
        setCheck({ slug, status: result.status })
      } catch (err) {
        if (controller.signal.aborted) return
        if (err instanceof ApiError && err.code === 'SALON_ALREADY_OWNED') void refresh().catch(handleFailure)
        handleFailure(err)
        setCheck({ slug, status: 'failed' })
      }
    }, 500)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [slug, retry, refresh])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !fields.validate(event.currentTarget) || status !== 'available') return
    setReviewing(true)
  }

  async function createSalon() {
    if (saving || status !== 'available') return
    setSaving(true)
    try {
      const owner = normalizeFullName(ownerName)
      const result = await api<Salon>('/salons', 'POST', { name: name.trim(), slug, ownerName: owner })
      saveName(owner)
      saveSalon(result)
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) setReviewing(false)
      // The address may have been claimed after the successful check.
      if (err instanceof ApiError && err.status === 409) {
        setReviewing(false)
        if (err.code === 'SALON_ALREADY_OWNED') {
          setCheck({ slug, status: 'failed' })
          void refresh().catch(handleFailure)
        } else setCheck({ slug, status: 'taken' })
      }
      handleFailure(err)
      setSaving(false)
    }
  }

  return (
    <section className={s.onboard + ' ' + s.panel}>
      <div className={s.intro}>
        <img src="/photos/salon.webp" width={2060} height={763} alt="" />
      </div>
      <div className={s.onboardFields}>
        <div className={s.row}>
          {salon && <BackLink href="/dashboard" label="بازگشت به سالن فعلی" />}
          <h1>سالن خود را بسازید</h1>
        </div>
        <p>
          با هر شمارهٔ موبایل یک سالن می‌سازید. شعبه‌ها را بعداً در همین سالن اضافه کنید.
          {plan &&
            ' پس از ساخت سالن، جزئیات پلن ' +
              plan.name +
              ' برای ' +
              formatNumber(months) +
              ' ماه را بررسی می‌کنید.'}
        </p>
        <form noValidate className={s.stack} onSubmit={submit}>
          <div className={s.field}>
            <label htmlFor="owner-name">نام و نام خانوادگی مالک سالن</label>
            <Input
              {...ownerInput}
              id="owner-name"
              aria-describedby={ownerInput['aria-describedby'] ?? 'owner-phone'}
              required
              maxLength={100}
              autoComplete="name"
              placeholder="مثلاً نازنین کریمی"
              value={ownerName}
              disabled={saving}
              onChange={(event) => setOwnerDraft(event.target.value)}
            />
            {fields.message('ownerName')}
            <span className={s.subtle} id="owner-phone">
              این نام در حساب شما با شمارهٔ <bdi dir="ltr">{persianDigits(user.phone)}</bdi> ذخیره می‌شود.
            </span>
          </div>
          <label className={s.field}>
            نام سالن
            <Input
              {...fields.input('name')}
              disabled={saving}
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="مثلاً سالن زیبایی یاس"
              autoComplete="organization"
            />
            {fields.message('name')}
          </label>
          <div className={s.field}>
            <label htmlFor="salon-slug">آدرس اینترنتی سالن</label>
            <span className={s.suffix} dir="ltr" data-status={status}>
              <AddressInput
                {...slugInput}
                id="salon-slug"
                aria-invalid={invalid}
                aria-describedby={slugInput['aria-describedby'] ?? 'slug-feedback'}
                disabled={saving}
                required
                value={slug}
                onChange={(event) => {
                  const next = normalizeSlug(event.target.value)
                  if (slug === next) return
                  if (status === 'failed' || status === 'taken') dismissToast()
                  setCheck(undefined)
                  setSlug(next)
                }}
                maxLength={40}
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
                placeholder="نام به انگلیسی"
              />
              .getmiray.ir
            </span>
            {fields.message('slug')}
            <div className={s.slugFeedback} id="slug-feedback" role="status" data-status={status}>
              {!slugInput['aria-invalid'] && (
                <>
                  {status === 'checking' && <LoaderCircle className={s.spin} size={15} aria-hidden />}
                  {status === 'available' && <CircleCheck size={15} aria-hidden />}
                  {invalid && <CircleAlert size={15} aria-hidden />}
                  {status ? messages[status] : 'با حروف انگلیسی و عدد بنویسید.'}
                  {status === 'failed' && (
                    <button
                      type="button"
                      onClick={() => {
                        dismissToast()
                        setCheck({ slug, status: 'checking' })
                        setRetry((value) => value + 1)
                      }}
                    >
                      بررسی دوباره
                    </button>
                  )}
                </>
              )}
            </div>
            <span className={s.subtle}>این آدرس بعداً قابل تغییر نیست.</span>
          </div>
          <button className={s.primary} type="submit" disabled={saving || (!!slug && status !== 'available')}>
            {saving ? 'در حال ساخت سالن…' : 'ساخت سالن'} <ArrowLeft size={18} />
          </button>
        </form>
        {reviewing && (
          <ConfirmDialog
            title="ساخت سالن"
            icon={Store}
            description={
              <>
                سالن «{name.trim()}» به نام {normalizeFullName(ownerName)} ثبت می‌شود. آدرس زیر بعداً قابل
                تغییر نیست.
              </>
            }
            preview={<bdi dir="ltr">{slug}.getmiray.ir</bdi>}
            confirmLabel="ساخت سالن"
            onCancel={() => setReviewing(false)}
            onConfirm={createSalon}
            busy={saving}
          />
        )}
        <AppVersion className={s.formVersion} />
      </div>
    </section>
  )
}

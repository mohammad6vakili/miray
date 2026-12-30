'use client'

import { PasswordField } from '@/components/PasswordField'
import { AppVersion } from '@/components/AppVersion'
import { AddressInput, Input } from '@/components/Inputs'
import { BackButton, BackLink } from '@/components/BackLink'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Check, CircleAlert, CircleCheck, Store } from 'lucide-react'
import { Skeleton } from '@/components/Skeleton'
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
  passwordError,
  planTotal,
  type AdminData,
  type Period,
  type Plan,
  salonSlugPattern,
  type SlugAvailability,
} from '@/lib/api'
import { FieldError, validation } from '@/components/Controls'
import { normalizePhone } from '@/lib/numbers'
import type { PlanChoice } from '@/lib/salon-routes'
import { launchUrl, PlatformLaunch } from '../../launch/PlatformLaunch'
import { ContactFields, useContactFields } from '../ContactFields'
import { PlanOptions } from './PlanOptions'
import c from './Onboarding.module.css'
import { handleFailure, useValidation, type useSalonSetup, planName } from '../shared'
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

const steps = [
  {
    label: 'مشخصات سالن',
    title: 'سالن خود را بسازید',
    description: 'برای این سالن یک آدرس مستقل انتخاب کنید. شعبه‌ها را بعداً از پنل همین سالن اضافه کنید.',
    hint: 'نام مالک و آدرس اینترنتی',
    photo: 'studio-menu',
  },
  {
    label: 'اطلاعات تماس',
    title: 'اطلاعات شعبهٔ اصلی',
    description: 'برای ادامه، شماره تماس و نشانی کامل شعبهٔ اصلی را وارد کنید.',
    hint: 'شماره و نشانی شعبهٔ اصلی',
    photo: 'reception-menu',
  },
  {
    label: 'اشتراک',
    title: 'انتخاب اشتراک',
    description: 'می‌توانید بعداً هم از پنل سالن اشتراک بخرید.',
    hint: 'انتخاب پلن و مدت اشتراک',
    photo: 'manager',
  },
]

function Progress({ step, back }: { step: number; back: (index: number) => void }) {
  return (
    <ol className={c.progress} aria-label="مراحل ساخت سالن">
      {steps.map(({ label, hint }, index) => {
        const done = index < step
        const content = (
          <>
            <span aria-hidden className={c.number}>
              {done ? <Check size={16} /> : formatNumber(index + 1)}
            </span>
            <span>
              {label}
              <small>{hint}</small>
            </span>
          </>
        )
        return (
          <li key={label} data-done={done} aria-current={step === index ? 'step' : undefined}>
            {done ? (
              <button type="button" onClick={() => back(index)} aria-label={'ویرایش ' + label}>
                {content}
              </button>
            ) : (
              <span>{content}</span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

type WizardProps =
  | ({ mode: 'owner'; suffix: string; initialPlan: PlanChoice | null } & ReturnType<typeof useSalonSetup>)
  | {
      mode: 'admin'
      data: AdminData
      initialPhone?: string
      suffix: string
      refresh: () => Promise<void>
      onCreated: (salon: AdminData['salons'][number]) => void
    }

export function SalonWizard(props: WizardProps) {
  const admin = props.mode === 'admin'
  const { refresh } = props
  const suffix = props.suffix
  const initialPlan = admin ? null : props.initialPlan
  const endpoint = admin ? '/admin/salons' : '/salons'
  const Heading = admin ? 'h2' : 'h1'
  const [step, setStep] = useState(0)
  const [backwards, setBackwards] = useState(false)
  const section = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)
  const contact = useContactFields(undefined, { required: true })
  const [plan, setPlan] = useState<Plan | undefined>(initialPlan?.plan)
  const [months, setMonths] = useState<Period>(initialPlan?.months ?? 1)
  const [ownerDraft, setOwnerDraft] = useState<string>()
  const [phoneDraft, setPhoneDraft] = useState(admin ? (props.initialPhone ?? '') : props.phone)
  const [phoneTouched, setPhoneTouched] = useState(false)
  const phone = normalizePhone(phoneDraft)
  const existing = admin ? props.data.users.find((user) => user.phone === phone) : undefined
  const needsPassword = admin ? !existing : props.needsPassword
  const [password, setPassword] = useState('')
  const ownerName = existing?.name ?? ownerDraft ?? (admin ? '' : props.name)
  const phoneError = !admin
    ? ''
    : existing?.isAdmin
      ? 'شمارهٔ مدیر میرای نمی‌تواند مالک سالن باشد.'
      : validation.phone(phoneDraft)
  const showPhoneError = !!phoneError && (phoneTouched || !!existing)
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [check, setCheck] = useState<{ slug: string; status: AddressStatus }>()
  const [retry, setRetry] = useState(0)
  // undefined keeps the dialog closed, null means an explicit skip.
  const [review, setReview] = useState<PlanChoice | null>()
  const [saving, setSaving] = useState(false)
  const [launch, setLaunch] = useState<{
    id: string
    choice: PlanChoice | null
    payload: Record<string, string | undefined>
    previous: string
    release: () => void
  }>()
  const fields = useValidation({
    ownerName: fullNameError,
    password: (value) => (needsPassword ? passwordError(value) : ''),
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

  function goTo(index: number) {
    moved.current = true
    setBackwards(index < step)
    setStep(index)
  }

  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    heading.current?.focus({ preventScroll: true })
    const card = section.current
    if (card && card.getBoundingClientRect().top < parseFloat(getComputedStyle(card).scrollMarginTop)) {
      card.scrollIntoView({ block: 'start' })
    }
  }, [step])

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
          endpoint + '/availability/' + slug,
          'GET',
          undefined,
          controller.signal,
        )
        if (!controller.signal.aborted) setCheck({ slug, status: result.status })
      } catch (err) {
        if (controller.signal.aborted) return
        if (err instanceof ApiError && err.status === 403) void refresh().catch(handleFailure)
        handleFailure(err)
        setCheck({ slug, status: 'failed' })
      }
    }, 500)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [slug, retry, refresh, endpoint])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    if (step === 0) {
      const form = event.currentTarget
      const valid = fields.validate(form, !phoneError)
      if (phoneError) {
        setPhoneTouched(true)
        form.querySelector<HTMLInputElement>('[name="ownerPhone"]')?.focus()
      }
      if (!valid || phoneError) return
      if (status !== 'available') {
        form.querySelector<HTMLInputElement>('[name="slug"]')?.focus()
        return
      }
      setOwnerDraft(normalizeFullName(ownerName))
      goTo(1)
    } else if (step === 1) {
      if (!contact.validate(event.currentTarget)) return
      goTo(2)
    } else {
      setReview(plan ? { plan, months } : null)
    }
  }

  async function createSalon() {
    if (saving || review === undefined || status !== 'available') return
    setSaving(true)
    try {
      const owner = normalizeFullName(ownerName)
      const payload = {
        name: name.trim(),
        slug,
        ownerName: owner,
        ...contact.data,
        ...(needsPassword && { password }),
      }
      if (admin) {
        const result = await api<AdminData['salons'][number]>(endpoint, 'POST', {
          ...payload,
          ownerPhone: phone,
          ...review,
        })
        props.onCreated(result)
      } else {
        const id = crypto.randomUUID()
        const previous = window.location.href
        const progress = launchUrl(window.location.origin, id, review)
        const release = props.beginSetup()
        window.history.replaceState(null, '', progress)
        setLaunch({ id, choice: review, payload, previous, release })
      }
    } catch (err) {
      if (err instanceof ApiError && [400, 409].includes(err.status)) {
        setReview(undefined)
        goTo(0)
        if (err.code === 'OWNER_NAME_MISMATCH' || err.code === 'ADMIN_OWNER') {
          if (!admin) setCheck({ slug, status: 'failed' })
          void refresh().catch(handleFailure)
        } else if (err.status === 409 && (!admin || err.code === 'SALON_SLUG_TAKEN')) {
          // The address may have been claimed after the successful check.
          setCheck({ slug, status: 'taken' })
        }
      }
      if (admin && err instanceof ApiError && err.status === 403) void refresh()
      handleFailure(err)
      setSaving(false)
    }
  }

  if (launch) {
    return (
      <PlatformLaunch
        requestId={launch.id}
        choice={launch.choice}
        draft={launch.payload}
        onEdit={(err) => {
          window.history.replaceState(null, '', launch.previous)
          launch.release()
          setLaunch(undefined)
          setSaving(false)
          if (err instanceof ApiError && [400, 409].includes(err.status)) {
            setReview(undefined)
            goTo(0)
            if (err.status === 409) setCheck({ slug, status: 'taken' })
          }
        }}
      />
    )
  }

  const current = steps[step]
  const finalAction = admin ? 'ساخت سالن' : plan ? 'ادامه برای خرید' : 'شروع رایگان'
  const description =
    admin && step === 0
      ? 'شمارهٔ مالک بدون ارسال کد تأیید می‌شود.'
      : admin && step === 2
        ? 'با انتخاب پلن، اشتراک بدون دریافت وجه فعال می‌شود.'
        : current.description
  return (
    <section
      ref={section}
      className={admin ? [s.shell, c.wizard, c.embedded].join(' ') : c.wizard}
      aria-labelledby="setup-title"
    >
      <div className={c.card}>
        <div className={c.sidebar}>
          <div className={c.poster} aria-hidden>
            {steps.map(({ photo }, index) => (
              <img key={photo} src={'/photos/' + photo + '.webp'} alt="" data-active={step === index} />
            ))}
            <div className={c.preview}>
              <span className={c.store}>
                <Store size={22} />
              </span>
              <div>
                <strong>{name.trim() || 'راه‌اندازی سالن'}</strong>
                {salonSlugPattern.test(slug) ? (
                  <bdi dir="ltr">
                    {slug}.{suffix}
                  </bdi>
                ) : (
                  <bdi>
                    مرحلهٔ {formatNumber(step + 1)} از {formatNumber(steps.length)}
                  </bdi>
                )}
              </div>
            </div>
          </div>
          <Progress step={step} back={goTo} />
        </div>
        <form key={step} noValidate className={c.form} data-back={backwards} onSubmit={submit}>
          <div className={c.content}>
            <header className={c.heading}>
              <div className={s.row}>
                {step === 0 && !admin && props.salon && (
                  <BackLink href="/dashboard" label="بازگشت به سالن فعلی" />
                )}
                <Heading ref={heading} tabIndex={-1} id="setup-title">
                  {admin && step === 0 ? 'مشخصات مالک و سالن' : current.title}
                </Heading>
              </div>
              <p>{description}</p>
            </header>
            {step === 0 && (
              <div className={s.stack}>
                <div className={admin ? c.ownerFields : undefined}>
                  {admin && (
                    <div className={s.field}>
                      <label htmlFor="owner-mobile">شماره موبایل مالک</label>
                      <Input
                        type="tel"
                        name="ownerPhone"
                        id="owner-mobile"
                        dir="ltr"
                        required
                        autoComplete="off"
                        placeholder="۰۹۱۲۱۲۳۴۵۶۷"
                        maxLength={22}
                        disabled={saving}
                        value={phoneDraft}
                        aria-invalid={showPhoneError}
                        aria-describedby={showPhoneError ? 'owner-mobile-error' : undefined}
                        onChange={(event) => {
                          const next = event.target.value
                          if (existing && normalizePhone(next) !== phone) setOwnerDraft(undefined)
                          if (normalizePhone(next) !== phone && password) setPassword('')
                          setPhoneDraft(next)
                        }}
                        onBlur={() => setPhoneTouched(true)}
                      />
                      <FieldError id="owner-mobile-error" message={showPhoneError ? phoneError : ''} />
                    </div>
                  )}
                  <div className={s.field}>
                    <label htmlFor="owner-name">نام و نام خانوادگی مالک</label>
                    <Input
                      {...(existing ? { name: 'ownerName', readOnly: true } : ownerInput)}
                      id="owner-name"
                      readOnly={!!existing || (!admin && !needsPassword)}
                      aria-describedby={
                        existing
                          ? 'owner-phone'
                          : (ownerInput['aria-describedby'] ?? (admin ? undefined : 'owner-phone'))
                      }
                      required
                      maxLength={100}
                      autoComplete={admin ? 'off' : 'name'}
                      placeholder="مثلاً نازنین کریمی"
                      value={ownerName}
                      disabled={saving}
                      onChange={(event) => setOwnerDraft(event.target.value)}
                    />
                    {!existing && fields.message('ownerName')}
                    {existing && (
                      <span className={s.subtle} id="owner-phone">
                        نام حساب فعلی حفظ می‌شود.
                      </span>
                    )}
                    {!admin && (
                      <span className={s.subtle} id="owner-phone">
                        این نام برای حساب <bdi dir="ltr">{persianDigits(phone)}</bdi> ثبت می‌شود.
                      </span>
                    )}
                  </div>
                </div>
                {needsPassword && (
                  <PasswordField
                    {...fields.input('password')}
                    label={admin ? 'رمز عبور اولیهٔ مالک' : 'رمز عبور حساب'}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={saving}
                    message={fields.message('password')}
                  />
                )}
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
                    .{suffix}
                  </span>
                  {fields.message('slug')}
                  <div
                    className={s.slugFeedback}
                    id="slug-feedback"
                    role="status"
                    data-status={status}
                    aria-label={status === 'checking' ? messages.checking : undefined}
                  >
                    {!slugInput['aria-invalid'] && (
                      <>
                        {status === 'available' && <CircleCheck size={15} aria-hidden />}
                        {invalid && <CircleAlert size={15} aria-hidden />}
                        {status === 'checking' ? (
                          <Skeleton width="50%" height={12} />
                        ) : status ? (
                          messages[status]
                        ) : (
                          'با حروف انگلیسی و عدد بنویسید. این آدرس ثابت است.'
                        )}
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
                </div>
              </div>
            )}
            {step === 1 && <ContactFields fields={contact} />}
            {step === 2 && (
              <PlanOptions
                grant={admin}
                plan={plan}
                months={months}
                select={setPlan}
                changePeriod={setMonths}
              />
            )}
          </div>
          <div className={c.actions}>
            {step > 0 && (
              <BackButton
                text="مرحله قبل"
                label={'مرحله قبل، بازگشت به ' + steps[step - 1].label}
                onClick={() => goTo(step - 1)}
                disabled={saving}
              />
            )}
            <button className={s.primary} type="submit" disabled={saving}>
              {step < 2 ? 'ادامه' : finalAction}
              {step < 2 || (plan && !admin) ? (
                <ArrowLeft size={17} aria-hidden />
              ) : (
                <Check size={17} aria-hidden />
              )}
            </button>
          </div>
        </form>
      </div>
      {!admin && <AppVersion className={c.version} />}
      {review !== undefined && (
        <ConfirmDialog
          title="تأیید ساخت سالن"
          icon={Store}
          description={
            admin
              ? 'شمارهٔ مالک را بررسی کنید. این شماره بدون ارسال کد تأیید می‌شود و آدرس اینترنتی سالن پس از ثبت قابل تغییر نیست.'
              : 'اطلاعات سالن را بررسی کنید. آدرس اینترنتی بعد از ثبت قابل تغییر نیست.'
          }
          preview={
            <dl className={c.summary} dir="rtl">
              <div>
                <dt>سالن</dt>
                <dd>{name.trim()}</dd>
              </div>
              <div>
                <dt>مالک</dt>
                <dd>{normalizeFullName(ownerName)}</dd>
              </div>
              {admin && (
                <div>
                  <dt>موبایل مالک</dt>
                  <dd>
                    <bdi dir="ltr">{persianDigits(phone)}</bdi>
                  </dd>
                </div>
              )}
              <div>
                <dt>آدرس اینترنتی</dt>
                <dd>
                  <bdi dir="ltr">
                    {slug}.{suffix}
                  </bdi>
                </dd>
              </div>
              <div>
                <dt>اشتراک</dt>
                <dd>
                  {review
                    ? planName(review.plan) + '، ' + formatNumber(review.months) + ' ماهه'
                    : 'بدون اشتراک'}
                </dd>
              </div>
              {review &&
                (admin ? (
                  <div>
                    <dt>فعال‌سازی</dt>
                    <dd>بدون دریافت وجه</dd>
                  </div>
                ) : (
                  <div>
                    <dt>پرداخت در گام بعد</dt>
                    <dd>{formatNumber(planTotal(review.plan, review.months))} تومان</dd>
                  </div>
                ))}
            </dl>
          }
          confirmLabel={admin && review ? 'ساخت و فعال‌سازی' : 'ساخت سالن'}
          onCancel={() => setReview(undefined)}
          onConfirm={createSalon}
          busy={saving}
        />
      )}
    </section>
  )
}

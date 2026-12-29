'use client'

import { AppVersion } from '@/components/AppVersion'
import { AddressInput, Input } from '@/components/Inputs'
import { BackButton, BackLink } from '@/components/BackLink'
import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Check, CircleAlert, CircleCheck, LoaderCircle, Minus, Store } from 'lucide-react'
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
  planTotal,
  type Period,
  type Plan,
  salonSlugPattern,
  type Salon,
  type SlugAvailability,
} from '@/lib/api'
import { validation } from '@/components/Controls'
import { planChoice, type PlanChoice } from '@/lib/salon-routes'
import { ContactFields, useContactValidation, type ContactDraft } from '../ContactFields'
import { PlanOptions } from './PlanOptions'
import c from './Onboarding.module.css'
import { handleFailure, useValidation, useDashboard, planName } from '../shared'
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
    description: 'با هر شمارهٔ موبایل یک سالن می‌سازید. شعبه‌ها را بعداً اضافه کنید.',
    hint: 'نام مالک و آدرس اینترنتی',
    photo: 'studio-menu',
  },
  {
    label: 'اطلاعات تماس',
    title: 'اطلاعات شعبهٔ اصلی',
    description: 'این اطلاعات اختیاری است و بعداً در «سالن و شعبه‌ها» قابل ویرایش است.',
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

function Progress({
  step,
  back,
  includeContact,
}: {
  step: number
  back: (index: number) => void
  includeContact: boolean
}) {
  return (
    <ol className={c.progress} aria-label="مراحل ساخت سالن">
      {steps.map(({ label, hint }, index) => {
        const done = index < step
        const skipped = done && index === 1 && !includeContact
        const content = (
          <>
            <span aria-hidden className={c.number}>
              {skipped ? <Minus size={16} /> : done ? <Check size={16} /> : formatNumber(index + 1)}
            </span>
            <span>
              {label}
              <small>{skipped ? 'رد شده' : hint}</small>
            </span>
          </>
        )
        return (
          <li
            key={label}
            data-done={done}
            data-skipped={skipped}
            aria-current={step === index ? 'step' : undefined}
          >
            {done ? (
              <button
                type="button"
                onClick={() => back(index)}
                aria-label={'ویرایش ' + label + (skipped ? ' (رد شده)' : '')}
              >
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

export default function CreateSalon() {
  const { salon, user, finishSetup, refresh } = useDashboard()
  const query = useSearchParams()
  const initialPlan = planChoice(query)
  const [step, setStep] = useState(0)
  const [backwards, setBackwards] = useState(false)
  const section = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)
  const [contact, setContact] = useState<ContactDraft>({ phone: '', city: '', address: '' })
  const [includeContact, setIncludeContact] = useState(false)
  const contactFields = useContactValidation()
  const [plan, setPlan] = useState<Plan | undefined>(initialPlan?.plan)
  const [months, setMonths] = useState<Period>(initialPlan?.months ?? 1)
  const [ownerDraft, setOwnerDraft] = useState<string>()
  const ownerName = ownerDraft ?? user.name ?? ''
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [check, setCheck] = useState<{ slug: string; status: AddressStatus }>()
  const [retry, setRetry] = useState(0)
  // undefined keeps the dialog closed, null means an explicit skip.
  const [review, setReview] = useState<PlanChoice | null>()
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
          '/salons/availability/' + slug,
          'GET',
          undefined,
          controller.signal,
        )
        if (!controller.signal.aborted) setCheck({ slug, status: result.status })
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
    if (saving) return
    if (step === 0) {
      if (!fields.validate(event.currentTarget) || status !== 'available') return
      setOwnerDraft(normalizeFullName(ownerName))
      goTo(1)
    } else if (step === 1) {
      if (!contactFields.validate(event.currentTarget)) return
      setIncludeContact(Object.values(contact).some((value) => !!value.trim()))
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
      const result = await api<Salon>('/salons', 'POST', {
        name: name.trim(),
        slug,
        ownerName: owner,
        ...(includeContact && {
          phone: englishDigits(contact.phone.trim()),
          city: contact.city.trim(),
          address: contact.address.trim(),
        }),
      })
      finishSetup(result, owner, review)
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setReview(undefined)
        goTo(0)
      }
      // The address may have been claimed after the successful check.
      if (err instanceof ApiError && err.status === 409) {
        setReview(undefined)
        if (err.code === 'SALON_ALREADY_OWNED') {
          setCheck({ slug, status: 'failed' })
          void refresh().catch(handleFailure)
        } else {
          setCheck({ slug, status: 'taken' })
          goTo(0)
        }
      }
      handleFailure(err)
      setSaving(false)
    }
  }

  const current = steps[step]
  return (
    <section ref={section} className={c.wizard} aria-labelledby="setup-title">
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
                  <bdi dir="ltr">{slug}.getmiray.ir</bdi>
                ) : (
                  <bdi>
                    مرحلهٔ {formatNumber(step + 1)} از {formatNumber(steps.length)}
                  </bdi>
                )}
              </div>
            </div>
          </div>
          <Progress step={step} back={goTo} includeContact={includeContact} />
        </div>
        <form key={step} noValidate className={c.form} data-back={backwards} onSubmit={submit}>
          <div className={c.content}>
            <header className={c.heading}>
              <div className={s.row}>
                {step === 0 && salon && <BackLink href="/dashboard" label="بازگشت به سالن فعلی" />}
                <h1 ref={heading} tabIndex={-1} id="setup-title">
                  {current.title}
                </h1>
                {step === 1 && (
                  <button
                    className={s.textAction}
                    type="button"
                    onClick={() => {
                      setIncludeContact(false)
                      goTo(2)
                    }}
                  >
                    فعلاً رد می‌کنم
                  </button>
                )}
              </div>
              <p>{current.description}</p>
            </header>
            {step === 0 && (
              <div className={s.stack}>
                <div className={s.field}>
                  <label htmlFor="owner-name">نام و نام خانوادگی مالک</label>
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
                    این نام برای حساب <bdi dir="ltr">{persianDigits(user.phone)}</bdi> ثبت می‌شود.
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
                        {status ? messages[status] : 'با حروف انگلیسی و عدد بنویسید. این آدرس ثابت است.'}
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
            {step === 1 && <ContactFields value={contact} onChange={setContact} fields={contactFields} />}
            {step === 2 && (
              <PlanOptions plan={plan} months={months} select={setPlan} changePeriod={setMonths} />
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
            <button
              className={s.primary}
              type="submit"
              disabled={saving || (step === 0 && !!slug && status !== 'available')}
            >
              {step < 2 ? 'ادامه' : plan ? 'ادامه برای خرید' : 'ساخت سالن'}
              {step < 2 || plan ? <ArrowLeft size={17} aria-hidden /> : <Check size={17} aria-hidden />}
            </button>
          </div>
        </form>
      </div>
      <AppVersion className={c.version} />
      {review !== undefined && (
        <ConfirmDialog
          title="تأیید ساخت سالن"
          icon={Store}
          description="اطلاعات سالن را بررسی کنید. آدرس اینترنتی بعد از ثبت قابل تغییر نیست."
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
              <div>
                <dt>آدرس اینترنتی</dt>
                <dd>
                  <bdi dir="ltr">{slug}.getmiray.ir</bdi>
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
              {review && (
                <div>
                  <dt>پرداخت در گام بعد</dt>
                  <dd>{formatNumber(planTotal(review.plan, review.months))} تومان</dd>
                </div>
              )}
            </dl>
          }
          confirmLabel="ساخت سالن"
          onCancel={() => setReview(undefined)}
          onConfirm={createSalon}
          busy={saving}
        />
      )}
    </section>
  )
}

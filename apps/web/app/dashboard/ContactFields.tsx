import { useId, useState, type ChangeEvent } from 'react'
import { FieldError, Select } from '@/components/Controls'
import { normalizePhone } from '@/lib/numbers'
import { Input, Textarea } from '@/components/Inputs'
import { branchAddressErrors, englishDigits, iranianProvinces, type BranchAddress } from '@/lib/api'
import s from './dashboard.module.css'

const provinces = iranianProvinces.map((name) => ({ value: name, label: name }))
type ContactDraft = BranchAddress & { phone: string }

function contactPhoneError(value: string, required: boolean) {
  if (!value.trim()) return required ? 'شماره تماس سالن را وارد کنید.' : ''
  const phone = normalizePhone(value)
  return /^0\d{10}$/.test(phone) ? '' : 'شماره تماس را با پیش‌شماره، در ۱۱ رقم بنویسید.'
}

export function useContactFields(initial?: ContactDraft, { required = false } = {}) {
  const [values, setValues] = useState<ContactDraft>(() => ({
    phone: initial?.phone ?? '',
    province: initial?.province ?? '',
    city: initial?.city ?? '',
    address: initial?.address ?? '',
  }))
  const [submitted, setSubmitted] = useState(false)
  const data = {
    phone: englishDigits(values.phone.trim()),
    province: values.province,
    city: values.city.trim(),
    address: values.address.trim(),
  }
  // A telephone or name change must not require completing an old address.
  const unchanged =
    !required &&
    initial &&
    data.province === initial.province &&
    englishDigits(data.city) === englishDigits(initial.city) &&
    englishDigits(data.address) === englishDigits(initial.address)
  const errors = {
    phone: contactPhoneError(data.phone, required),
    ...(unchanged ? { province: '', city: '', address: '' } : branchAddressErrors(data, required)),
  }

  function validate(form: HTMLFormElement, focus = true) {
    setSubmitted(true)
    const first = Object.entries(errors).find(([, message]) => message)?.[0]
    if (first && focus) {
      form
        .querySelector<HTMLElement>(first === 'province' ? '[role="combobox"]' : '[name="' + first + '"]')
        ?.focus()
    }
    return !first
  }

  function change(key: keyof ContactDraft, value: string) {
    setValues((previous) => ({ ...previous, [key]: value }))
  }

  return { data, values, change, required, errors: submitted ? errors : undefined, validate }
}

type Props = {
  fields: ReturnType<typeof useContactFields>
  disabled?: boolean
  phoneLabel?: string
}

export function ContactFields({ fields, disabled, phoneLabel = 'شماره تماس سالن' }: Props) {
  const id = useId()
  const { values, change, required, errors } = fields
  function bind(key: keyof ContactDraft) {
    return {
      name: key,
      value: values[key],
      disabled,
      required,
      'aria-invalid': !!errors?.[key],
      'aria-describedby': errors?.[key] ? id + key : undefined,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        change(key, event.currentTarget.value),
    }
  }

  return (
    <div className={s.stack}>
      <label className={s.field}>
        {phoneLabel}
        <Input
          {...bind('phone')}
          type="tel"
          inputMode="tel"
          maxLength={30}
          dir="ltr"
          placeholder="۰۲۱۸۸۷۷۶۶۵۵"
        />
        <FieldError message={errors?.phone} id={id + 'phone'} />
      </label>
      <div className={s.addressRegion}>
        <div className={s.field}>
          استان
          <Select
            className={required ? s.provinceSelect : undefined}
            name="province"
            label="استان"
            value={values.province}
            onChange={(value) => change('province', value)}
            options={provinces}
            placeholder="انتخاب استان"
            searchPlaceholder="جست‌وجوی استان"
            clearable={!required}
            required={required}
            disabled={disabled}
            error={errors?.province}
          />
        </div>
        <label className={s.field}>
          شهر
          <Input {...bind('city')} autoComplete="address-level2" maxLength={80} placeholder="نام شهر" />
          <FieldError message={errors?.city} id={id + 'city'} />
        </label>
      </div>
      <label className={s.field}>
        نشانی
        <Textarea
          {...bind('address')}
          autoComplete="street-address"
          rows={2}
          maxLength={500}
          placeholder="خیابان، کوچه و پلاک"
        />
        <FieldError message={errors?.address} id={id + 'address'} />
      </label>
    </div>
  )
}

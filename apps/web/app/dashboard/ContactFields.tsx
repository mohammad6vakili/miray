import type { ChangeEvent } from 'react'
import { Input, Textarea } from '@/components/Inputs'
import { englishDigits } from '@/lib/api'
import { useValidation } from './shared'
import s from './dashboard.module.css'

export type ContactDraft = { phone: string; city: string; address: string }

export function contactPhoneError(value: string) {
  const phone = englishDigits(value)
    .replace(/[\s()-]/g, '')
    .replace(/^(?:\+98|0098)/, '0')
  return !value.trim() || /^0\d{10}$/.test(phone) ? '' : 'شماره تماس را با پیش‌شماره، در ۱۱ رقم بنویسید.'
}

export function useContactValidation() {
  return useValidation({ phone: contactPhoneError })
}

type Props = {
  fields: ReturnType<typeof useContactValidation> | ReturnType<typeof useValidation<'name' | 'phone'>>
  disabled?: boolean
  phoneLabel?: string
} & ({ value: ContactDraft; onChange: (value: ContactDraft) => void } | { defaultValue?: ContactDraft })

export function ContactFields(props: Props) {
  const { fields, disabled, phoneLabel = 'شماره تماس سالن' } = props
  function bind(key: keyof ContactDraft) {
    if (!('value' in props)) return { defaultValue: props.defaultValue?.[key] ?? '' }
    return {
      value: props.value[key],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        props.onChange({ ...props.value, [key]: event.currentTarget.value }),
    }
  }

  return (
    <div className={s.stack}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))',
          alignItems: 'start',
          gap: 14,
        }}
      >
        <label className={s.field}>
          {phoneLabel}
          <Input
            {...fields.input('phone')}
            {...bind('phone')}
            disabled={disabled}
            type="tel"
            inputMode="tel"
            maxLength={30}
            dir="ltr"
            placeholder="۰۲۱۸۸۷۷۶۶۵۵"
          />
          {fields.message('phone')}
        </label>
        <label className={s.field}>
          شهر
          <Input
            name="city"
            {...bind('city')}
            disabled={disabled}
            autoComplete="address-level2"
            maxLength={80}
            placeholder="مثلاً تهران"
          />
        </label>
      </div>
      <label className={s.field}>
        نشانی
        <Textarea
          name="address"
          {...bind('address')}
          disabled={disabled}
          autoComplete="street-address"
          rows={2}
          maxLength={500}
          placeholder="خیابان، کوچه و پلاک"
        />
      </label>
    </div>
  )
}

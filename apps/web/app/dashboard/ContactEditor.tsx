import { useState, type FormEvent } from 'react'
import { Input } from '@/components/Inputs'
import { validation } from '@/components/Controls'
import { englishDigits, type Branch, type Salon } from '@/lib/api'
import { ContactFields, contactPhoneError } from './ContactFields'
import { Dialog, useValidation } from './shared'
import s from './dashboard.module.css'

type Contact = Pick<Salon, 'name' | 'phone' | 'city' | 'address'>

export function branchText(value: string) {
  return englishDigits(value.trim())
    .toLowerCase()
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replace(/\s+/g, ' ')
}

type Props = {
  salon?: Salon
  branch?: Branch
  branches?: Branch[]
  busy: boolean
  close: () => void
  save: (contact: Partial<Contact>) => void
}

export function ContactEditor({ salon, branch, branches, busy, close, save }: Props) {
  // Compare an uncontrolled form with the values that populated it. A dashboard
  // refresh while editing must not turn untouched fields into updates.
  const [current] = useState(salon ?? branch)
  const title = salon ? 'ویرایش اطلاعات سالن' : branch ? 'ویرایش شعبه' : 'افزودن شعبه'
  const label = salon ? 'نام سالن' : 'نام شعبه'
  const edit = useValidation({
    name: (value) =>
      validation.required(value, label, 2) ||
      (branches?.some((item) => item.id !== branch?.id && branchText(item.name) === branchText(value))
        ? 'این نام برای شعبهٔ دیگری ثبت شده است.'
        : ''),
    phone: contactPhoneError,
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !edit.validate(event.currentTarget)) return
    const data = new FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? '').trim()
    const values: Partial<Contact> = {
      name: field('name'),
      phone: englishDigits(field('phone')),
      city: field('city'),
      address: field('address'),
    }
    if (current) {
      for (const key of Object.keys(values) as (keyof Contact)[]) {
        if (englishDigits(values[key] ?? '') === englishDigits(current[key])) delete values[key]
      }
    }
    if (!Object.keys(values).length) return close()
    save(values)
  }
  return (
    <Dialog title={title} close={close} busy={busy}>
      <form noValidate onSubmit={submit} className={s.stack}>
        <label className={s.field}>
          {label}
          <Input
            required
            disabled={busy}
            {...edit.input('name')}
            minLength={2}
            placeholder={salon ? undefined : 'مثلاً شعبه سعادت‌آباد'}
            maxLength={100}
            defaultValue={current?.name ?? ''}
          />
          {edit.message('name')}
        </label>
        <ContactFields
          fields={edit}
          defaultValue={current}
          disabled={busy}
          phoneLabel={salon ? 'تلفن سالن' : 'شماره تماس'}
        />
        {(salon || branch?.primary) && (
          <p className={s.subtle}>تلفن و نشانی شعبهٔ اصلی در صفحهٔ خانه هم نمایش داده می‌شود.</p>
        )}
        <button disabled={busy} className={s.primary}>
          {busy ? 'در حال ذخیره…' : current ? 'ذخیره تغییرات' : 'ثبت شعبه'}
        </button>
      </form>
    </Dialog>
  )
}

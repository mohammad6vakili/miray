import { useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Camera, Store, Trash2 } from 'lucide-react'
import { FieldError, validation } from '@/components/Controls'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { AddressInput, Input, Textarea } from '@/components/Inputs'
import { englishDigits, instagramPattern, type SalonSettings } from '@/lib/api'
import { photoAccept, photoError, thumbnail } from '@/lib/thumbnail'
import { Dialog, useValidation } from '../shared'
import s from '../dashboard.module.css'
import c from './Settings.module.css'

export function Logo({ logo }: { logo: string | null }) {
  return (
    <span className={c.logo}>
      {logo ? (
        <img src={logo} alt="لوگوی سالن" width={76} height={76} />
      ) : (
        <Store size={30} strokeWidth={1.6} />
      )}
    </span>
  )
}

// Also accept a pasted profile link, but store only the validated handle.
function handle(value: string) {
  return englishDigits(value.trim())
    .replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\//i, '')
    .replace(/^@/, '')
    .replace(/\/?(?:\?.*)?$/, '')
}

type Profile = Partial<{ name: string; description: string; instagram: string; logo: string | null }>
type Props = { settings: SalonSettings; busy: boolean; save: (profile: Profile) => void; close: () => void }

export function ProfileEditor({ settings: initial, busy, save, close }: Props) {
  const [settings] = useState(initial)
  const input = useRef<HTMLInputElement>(null)
  const errorId = useId()
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [logo, setLogo] = useState(settings.logo)
  const disabled = reading || busy
  const form = useValidation({
    name: (value) => validation.required(value, 'نام سالن', 2),
    instagram: (value) =>
      !value.trim() || instagramPattern.test(handle(value))
        ? ''
        : 'نام کاربری اینستاگرام را با حروف انگلیسی، عدد، نقطه یا زیرخط وارد کنید.',
  })

  async function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file || disabled) return
    const problem = photoError(file)
    if (problem) return setError(problem)
    setError('')
    setReading(true)
    const preview = await thumbnail(file, 'contain').catch(() => undefined)
    if (preview) setLogo(preview)
    else setError('این تصویر خوانده نشد. تصویر دیگری انتخاب کنید.')
    setReading(false)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled || !form.validate(event.currentTarget)) return
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    const description = String(data.get('description')).trim()
    const instagram = handle(String(data.get('instagram')))
    const changed: Profile = {}
    if (englishDigits(name) !== englishDigits(settings.salon.name)) changed.name = name
    if (englishDigits(description) !== englishDigits(settings.description)) changed.description = description
    if (instagram !== settings.instagram) changed.instagram = instagram
    if (logo !== settings.logo) changed.logo = logo
    if (!Object.keys(changed).length) return close()
    save(changed)
  }

  return (
    <Dialog title="ویرایش مشخصات سالن" close={close} busy={disabled}>
      <form className={s.stack} noValidate onSubmit={submit}>
        <div>
          <div className={c.upload}>
            <Logo logo={logo} />
            <div>
              <input ref={input} type="file" accept={photoAccept} hidden onChange={select} />
              <div className={s.actions}>
                <button
                  type="button"
                  className={s.secondary}
                  disabled={disabled}
                  aria-invalid={!!error}
                  aria-describedby={error ? errorId : undefined}
                  onClick={() => input.current?.click()}
                >
                  <Camera size={17} />
                  {reading ? 'در حال آماده‌سازی…' : logo ? 'تغییر لوگو' : 'افزودن لوگو'}
                </button>
                {logo && (
                  <button
                    type="button"
                    disabled={disabled}
                    className={s.danger}
                    aria-label="حذف لوگو"
                    onClick={() => setRemoving(true)}
                  >
                    <Trash2 size={17} />
                  </button>
                )}
              </div>
              <span className={s.subtle}>JPG، PNG یا WebP تا ۸ مگابایت</span>
            </div>
          </div>
          <FieldError message={error} id={errorId} />
        </div>
        <label className={s.field}>
          نام سالن
          <Input
            required
            disabled={disabled}
            defaultValue={settings.salon.name}
            {...form.input('name')}
            maxLength={100}
          />
          {form.message('name')}
        </label>
        <label className={s.field}>
          معرفی کوتاه
          <Textarea
            name="description"
            rows={3}
            maxLength={600}
            defaultValue={settings.description}
            placeholder="دربارهٔ سالن و خدماتتان بنویسید"
            disabled={disabled}
          />
        </label>
        <label className={s.field}>
          اینستاگرام
          <AddressInput
            {...form.input('instagram')}
            maxLength={256}
            defaultValue={settings.instagram}
            disabled={disabled}
            placeholder="@salon"
            autoCapitalize="none"
            spellCheck={false}
          />
          {form.message('instagram')}
        </label>
        <button className={s.primary} disabled={disabled}>
          {busy ? 'در حال ذخیره…' : 'ذخیره تغییرات'}
        </button>
      </form>
      {removing && (
        <ConfirmDialog
          danger
          title="لوگوی سالن حذف شود؟"
          description="تغییر لوگو پس از ذخیرهٔ مشخصات سالن اعمال می‌شود."
          confirmLabel="حذف لوگو"
          icon={Trash2}
          onCancel={() => setRemoving(false)}
          onConfirm={() => {
            setRemoving(false)
            setLogo(null)
            setError('')
          }}
        />
      )}
    </Dialog>
  )
}

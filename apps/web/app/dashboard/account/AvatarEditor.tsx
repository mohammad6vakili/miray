import { useId, useRef, useState, type ChangeEvent } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError } from '@/components/Controls'
import { api, avatarMaxLength, avatarSize } from '@/lib/api'
import { Dialog, handleFailure, useDashboard } from '../shared'
import { Avatar } from './Avatar'
import a from './Account.module.css'
import s from '../dashboard.module.css'

const types = ['image/jpeg', 'image/png', 'image/webp']

// Keep the original photo on the device and send only the square preview.
async function thumbnail(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { naturalWidth: w, naturalHeight: h } = image
    const side = Math.min(w, h)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = avatarSize
    const context = canvas.getContext('2d')
    if (!context) return
    context.fillStyle = '#fff'
    context.fillRect(0, 0, avatarSize, avatarSize)
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, (w - side) / 2, (h - side) / 2, side, side, 0, 0, avatarSize, avatarSize)
    for (const quality of [0.9, 0.75, 0.55, 0.35]) {
      const result = canvas.toDataURL('image/jpeg', quality)
      if (result.length <= avatarMaxLength) return result
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function AvatarEditor({ disabled }: { disabled: boolean }) {
  const { user, refresh } = useDashboard()
  const input = useRef<HTMLInputElement>(null)
  const errorId = useId()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState('')
  const [removing, setRemoving] = useState(false)

  async function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file || busy || disabled) return
    if (!types.includes(file.type)) return setError('یک عکس با فرمت JPG، PNG یا WebP انتخاب کنید.')
    if (file.size > 8 * 1024 * 1024) return setError('حجم عکس باید حداکثر ۸ مگابایت باشد.')
    setError('')
    setBusy(true)
    const photo = await thumbnail(file).catch(() => undefined)
    if (photo) setPreview(photo)
    else setError('این عکس خوانده نشد. عکس دیگری انتخاب کنید.')
    setBusy(false)
  }

  async function save(avatar: string | null) {
    if (busy) return
    setBusy(true)
    try {
      await api('/me/avatar', 'PATCH', { avatar })
      await refresh()
      setPreview('')
      setRemoving(false)
      setError('')
    } catch (err) {
      handleFailure(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className={a.photo}>
        <Avatar user={user} size={72} />
        <div className={a.info}>
          <h2>عکس پروفایل</h2>
          <span className={s.subtle}>
            <bdi>JPG</bdi>، <bdi>PNG</bdi> یا <bdi>WebP</bdi> تا ۸ مگابایت
          </span>
        </div>
        <div className={a.photoActions}>
          <input ref={input} type="file" hidden accept={types.join(',')} onChange={select} />
          <button
            type="button"
            className={s.secondary}
            disabled={disabled || busy}
            onClick={() => input.current?.click()}
            aria-invalid={!!error}
            aria-describedby={error ? errorId : undefined}
          >
            <Camera size={17} />
            {user.avatar ? 'تغییر عکس' : 'افزودن عکس'}
          </button>
          {user.avatar && (
            <button
              type="button"
              className={a.remove}
              aria-label="حذف عکس پروفایل"
              disabled={disabled || busy}
              onClick={() => setRemoving(true)}
            >
              <Trash2 size={17} /> حذف
            </button>
          )}
          <FieldError id={errorId} message={error} />
        </div>
      </div>

      {preview && (
        <Dialog title="پیش‌نمایش عکس پروفایل" close={() => setPreview('')} busy={busy}>
          <div className={a.preview}>
            <Avatar user={{ name: user.name, avatar: preview }} size={160} />
          </div>
          <div className={a.previewActions}>
            <button className={s.primary} type="button" disabled={busy} onClick={() => save(preview)}>
              {busy ? 'در حال ذخیره…' : 'ذخیره عکس'}
            </button>
            <button className={s.secondary} type="button" disabled={busy} onClick={() => setPreview('')}>
              انصراف
            </button>
          </div>
        </Dialog>
      )}

      {removing && (
        <ConfirmDialog
          danger
          title="حذف عکس پروفایل"
          description="عکس فعلی از حساب کاربری شما حذف شود؟"
          confirmLabel="حذف عکس"
          icon={Trash2}
          busy={busy}
          onCancel={() => setRemoving(false)}
          onConfirm={() => save(null)}
        />
      )}
    </>
  )
}

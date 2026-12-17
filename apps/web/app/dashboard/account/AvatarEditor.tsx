import { useId, useRef, useState, type ChangeEvent } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError } from '@/components/Controls'
import { api } from '@/lib/api'
import { thumbnail, photoAccept, photoError } from '@/lib/thumbnail'
import { Dialog, handleFailure, useDashboard } from '../shared'
import { Avatar } from './Avatar'
import a from './Account.module.css'
import s from '../dashboard.module.css'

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
    const problem = photoError(file)
    if (problem) return setError(problem)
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
          <input ref={input} type="file" hidden accept={photoAccept} onChange={select} />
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

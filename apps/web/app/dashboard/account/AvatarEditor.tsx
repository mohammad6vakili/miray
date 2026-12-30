import { useId, useState } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError } from '@/components/Controls'
import { usePhotoEditor } from '@/components/PhotoEditor'
import { api, type User } from '@/lib/api'
import { handleFailure } from '../shared'
import { Avatar } from './Avatar'
import a from './Account.module.css'
import s from '../dashboard.module.css'

export function AvatarEditor({
  disabled,
  user,
  refresh,
}: {
  disabled: boolean
  user: User
  refresh: () => Promise<void>
}) {
  const errorId = useId()
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(false)
  const photo = usePhotoEditor({ kind: 'account', disabled: disabled || busy, onApply: save })

  async function save(avatar: string | null) {
    if (busy) return false
    setBusy(true)
    try {
      await api('/me/avatar', 'PATCH', { avatar })
      await refresh()
      setRemoving(false)
      photo.clearError()
      return true
    } catch (err) {
      handleFailure(err)
      return false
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
          {photo.picker}
          <button
            type="button"
            className={s.secondary}
            disabled={disabled || busy}
            onClick={photo.choose}
            aria-invalid={!!photo.error}
            aria-describedby={photo.error ? errorId : undefined}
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
          <FieldError id={errorId} message={photo.error} />
        </div>
      </div>

      {removing && (
        <ConfirmDialog
          danger
          title="حذف عکس پروفایل"
          description="عکس فعلی از حساب کاربری شما حذف شود؟"
          confirmLabel="حذف عکس"
          icon={Trash2}
          busy={busy}
          onCancel={() => setRemoving(false)}
          onConfirm={async () => {
            await save(null)
          }}
        />
      )}
    </>
  )
}

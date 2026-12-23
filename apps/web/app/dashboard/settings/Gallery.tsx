import { useId, useRef, useState, type ChangeEvent } from 'react'
import { ImagePlus, Images, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError } from '@/components/Controls'
import { galleryLimit } from '@/lib/api'
import { photoAccept, photoError, thumbnail } from '@/lib/thumbnail'
import { Dialog, fa } from '../shared'
import s from '../dashboard.module.css'
import c from './Gallery.module.css'

export function GalleryLink({
  photos,
  open,
  readOnly,
}: {
  photos: string[]
  open: () => void
  readOnly: boolean
}) {
  if (!photos.length && readOnly) return null
  return (
    <button type="button" className={c.link} disabled={readOnly} onClick={open} aria-haspopup="dialog">
      {photos.length > 0 ? (
        <span className={c.strip}>
          {photos.slice(0, 3).map((photo, i) => (
            <img key={i} width={36} height={36} src={photo} alt="" />
          ))}
        </span>
      ) : (
        <Images size={18} />
      )}
      تصاویر سالن {photos.length > 0 && <span className={s.subtle}>({fa(photos.length)})</span>}
    </button>
  )
}

type Props = {
  photos: string[]
  busy: boolean
  close: () => void
  save: (image: string, remove: boolean) => void
}
export function Gallery({ photos, busy, close, save }: Props) {
  const [index, setIndex] = useState(0)
  const [preview, setPreview] = useState('')
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState<string>()
  const input = useRef<HTMLInputElement>(null)
  const issue = useId()
  const current = preview || photos[index]
  const disabled = reading || busy
  async function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (disabled || !file) return
    const problem = photoError(file)
    if (problem) return setError(problem)
    setError('')
    setReading(true)
    const image = await thumbnail(file).catch(() => undefined)
    if (image) setPreview(image)
    else setError('عکس باز نشد. عکس دیگری انتخاب کنید.')
    setReading(false)
  }

  return (
    <Dialog title="تصاویر سالن" close={close} busy={disabled}>
      <div className={s.stack}>
        {current && (
          <div className={c.preview}>
            <img
              width={192}
              height={192}
              src={current}
              alt={preview ? 'پیش‌نمایش عکس جدید' : 'عکس ' + fa(index + 1) + ' سالن'}
            />
          </div>
        )}
        {!preview && photos.length > 1 && (
          <div className={c.thumbs}>
            {photos.map((photo, i) => (
              <button
                type="button"
                key={i}
                disabled={disabled}
                onClick={() => setIndex(i)}
                aria-pressed={index === i}
                aria-label={'نمایش عکس ' + fa(i + 1)}
              >
                <img src={photo} alt="" />
              </button>
            ))}
          </div>
        )}
        {!preview && (
          <div className={s.between}>
            <strong>
              {fa(photos.length)} از {fa(galleryLimit)} عکس
            </strong>
            {current && (
              <button
                className={s.danger}
                type="button"
                onClick={() => setDeleting(current)}
                disabled={disabled}
              >
                <Trash2 size={16} />
                حذف عکس
              </button>
            )}
          </div>
        )}
        {photos.length < galleryLimit && (
          <div>
            <input type="file" accept={photoAccept} hidden ref={input} onChange={select} />
            <button
              type="button"
              disabled={disabled}
              className={s.secondary + ' ' + s.full + ' ' + c.pick}
              onClick={() => input.current?.click()}
              aria-invalid={!!error}
              aria-describedby={error ? issue : undefined}
            >
              <ImagePlus size={17} />
              {reading ? 'در حال آماده‌سازی…' : preview ? 'انتخاب عکس دیگر' : 'افزودن عکس'}
            </button>
            <FieldError id={issue} message={error} />
            <p className={s.subtle}>
              عکس JPG، PNG یا WebP تا ۸ مگابایت را انتخاب کنید. برش مربعی عکس ذخیره می‌شود.
            </p>
          </div>
        )}
        {preview && (
          <div className={s.actions}>
            <button
              type="button"
              disabled={disabled || !!error}
              className={s.primary + ' ' + s.grow}
              onClick={() => save(preview, false)}
            >
              ذخیره عکس
            </button>
            <button
              type="button"
              disabled={disabled}
              className={s.secondary}
              onClick={() => {
                setPreview('')
                setError('')
              }}
            >
              انصراف
            </button>
          </div>
        )}
      </div>
      {deleting && (
        <ConfirmDialog
          title="عکس حذف شود؟"
          description="این عکس از تصاویر سالن حذف می‌شود."
          preview={<img src={deleting} width={110} height={110} alt="عکس انتخاب‌شده" />}
          icon={Trash2}
          danger
          busy={busy}
          confirmLabel="حذف عکس"
          onCancel={() => setDeleting(undefined)}
          onConfirm={() => save(deleting, true)}
        />
      )}
    </Dialog>
  )
}

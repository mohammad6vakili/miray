import { useId, useState } from 'react'
import { ImagePlus, Images, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError } from '@/components/Controls'
import { usePhotoEditor } from '@/components/PhotoEditor'
import { galleryLimit } from '@/lib/api'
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
  save: (image: string, remove: boolean) => Promise<boolean>
}
export function Gallery({ photos, busy, close, save }: Props) {
  const [index, setIndex] = useState(0)
  const [deleting, setDeleting] = useState<string>()
  const issue = useId()
  const current = photos[index]
  const photo = usePhotoEditor({ kind: 'gallery', disabled: busy, onApply: (image) => save(image, false) })

  return (
    <Dialog title="تصاویر سالن" close={close} busy={busy}>
      <div className={s.stack}>
        {current && (
          <div className={c.preview}>
            <img width={192} height={192} src={current} alt={'عکس ' + fa(index + 1) + ' سالن'} />
          </div>
        )}
        {photos.length > 1 && (
          <div className={c.thumbs}>
            {photos.map((photo, i) => (
              <button
                type="button"
                key={i}
                disabled={busy}
                onClick={() => setIndex(i)}
                aria-pressed={index === i}
                aria-label={'نمایش عکس ' + fa(i + 1)}
              >
                <img src={photo} alt="" />
              </button>
            ))}
          </div>
        )}
        <div className={s.between}>
          <strong>
            {fa(photos.length)} از {fa(galleryLimit)} عکس
          </strong>
          {current && (
            <button className={s.danger} type="button" onClick={() => setDeleting(current)} disabled={busy}>
              <Trash2 size={16} />
              حذف عکس
            </button>
          )}
        </div>
        {photos.length < galleryLimit && (
          <div>
            {photo.picker}
            <button
              type="button"
              disabled={busy}
              className={s.secondary + ' ' + s.full + ' ' + c.pick}
              onClick={photo.choose}
              aria-invalid={!!photo.error}
              aria-describedby={photo.error ? issue : undefined}
            >
              <ImagePlus size={17} />
              افزودن عکس
            </button>
            <FieldError id={issue} message={photo.error} />
            <p className={s.subtle}>
              عکس JPG، PNG یا WebP تا ۸ مگابایت را انتخاب کنید. برش مربعی عکس ذخیره می‌شود.
            </p>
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
          onConfirm={async () => {
            await save(deleting, true)
          }}
        />
      )}
    </Dialog>
  )
}

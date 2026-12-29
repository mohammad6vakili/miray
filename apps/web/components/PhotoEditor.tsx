'use client'

import { useEffect, useId, useRef, useState, type CSSProperties, type ChangeEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, Crop, FlipHorizontal2, Maximize, Minus, Plus, RotateCcw, RotateCw, X } from 'lucide-react'
import { formatNumber } from '@/lib/numbers'
import { flipCrop, initialCrop, maxZoom, rotateCrop, transformCrop } from '@/lib/photoCrop'
import { photoAccept, photoError, thumbnail, type Photo } from '@/lib/thumbnail'
import { CropImage, CropStage } from './CropStage'
import { Modal } from './Modal'
import { Skeleton, SkeletonGroup } from './Skeleton'
import s from './PhotoEditor.module.css'

const frames = {
  account: { title: 'ویرایش عکس پروفایل', confirm: 'ذخیره عکس', radius: 0.5 },
  staff: { title: 'ویرایش عکس همکار', confirm: 'تأیید عکس', radius: 0.5 },
  gallery: { title: 'ویرایش عکس سالن', confirm: 'ذخیره عکس', radius: 10 / 192 },
  logo: { title: 'ویرایش لوگوی سالن', confirm: 'تأیید لوگو', radius: 23 / 76 },
}

type Options = {
  kind: keyof typeof frames
  disabled: boolean
  // Form fields can stage a crop synchronously. Direct uploads return false on
  // failure so the user can retry without losing the original or their framing.
  onApply: (data: string) => void | Promise<boolean | void>
}

export function usePhotoEditor({ kind, disabled, onApply }: Options) {
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File>()
  const [source, setSource] = useState<Photo>()
  const [error, setError] = useState('')
  const radius = frames[kind].radius

  useEffect(() => {
    if (!file) return
    let active = true
    const image = new Image()
    const url = URL.createObjectURL(file)
    image.src = url
    image
      .decode()
      .then(() => {
        if (active) setSource({ image, width: image.naturalWidth, height: image.naturalHeight, radius })
      })
      .catch(() => {
        if (!active) return
        setFile(undefined)
        setError('این عکس باز نشد. عکس دیگری انتخاب کنید.')
      })
    return () => {
      active = false
      URL.revokeObjectURL(url)
    }
  }, [file, radius])

  function select(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!selected || disabled || file) return
    const problem = photoError(selected)
    setError(problem)
    if (!problem) setFile(selected)
  }

  function close() {
    setFile(undefined)
    setSource(undefined)
  }

  const picker = (
    <>
      <input type="file" ref={input} accept={photoAccept} hidden disabled={disabled} onChange={select} />
      {file &&
        createPortal(
          <PhotoEditor kind={kind} source={source} disabled={disabled} onApply={onApply} close={close} />,
          document.body,
        )}
    </>
  )
  return { picker, choose: () => input.current?.click(), error, clearError: () => setError('') }
}

function PhotoEditor({
  kind,
  source,
  disabled,
  onApply,
  close,
}: Options & { source?: Photo; close: () => void }) {
  const titleId = useId()
  const hintId = useId()
  const locked = useRef(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [crop, setCrop] = useState(() => initialCrop(kind === 'logo'))
  const { title, radius, confirm } = frames[kind]
  const busy = saving || disabled
  const zoom = Math.round(crop.zoom * 100)
  const adjust = (value: number) => {
    if (source && !busy) setCrop((current) => transformCrop(source, current, value))
  }

  async function apply() {
    if (!source || busy || locked.current) return
    locked.current = true
    setSaving(true)
    setError('')
    try {
      const result = thumbnail(source, crop)
      if (!result) return setError('عکس آماده نشد. کادر دیگری را امتحان کنید.')
      if ((await onApply(result)) !== false) close()
    } catch {
      setError('ذخیرهٔ عکس انجام نشد. دوباره تلاش کنید.')
    } finally {
      locked.current = false
      setSaving(false)
    }
  }

  return (
    <Modal className={s.dialog} titleId={titleId} descriptionId={hintId} busy={busy} onClose={close}>
      <div className={s.body} style={{ '--radius': radius * 100 + '%' } as CSSProperties}>
        <div className={s.header}>
          <div className={s.preview} role="img" aria-label="پیش‌نمایش عکس نهایی">
            {source ? <CropImage source={source} crop={crop} /> : <Skeleton height="100%" />}
          </div>
          <div>
            <h2 id={titleId}>{title}</h2>
            <p id={hintId}>عکس را بکشید یا بزرگ‌نمایی کنید.</p>
          </div>
          <button type="button" className={s.close} disabled={busy} onClick={close} aria-label="بستن">
            <X size={19} />
          </button>
        </div>
        {source ? (
          <CropStage source={source} crop={crop} setCrop={setCrop} disabled={busy} />
        ) : (
          <SkeletonGroup className={s.loading} label="در حال آماده‌سازی عکس">
            <Skeleton height="100%" radius={16} />
          </SkeletonGroup>
        )}
        <fieldset disabled={!source || busy} className={s.controls} aria-label="تنظیمات عکس">
          <div className={s.zoom} dir="ltr">
            <button
              type="button"
              aria-label="کوچک‌تر"
              disabled={zoom <= 100}
              onClick={() => adjust(crop.zoom - 0.1)}
            >
              <Minus size={18} />
            </button>
            <input
              aria-label="بزرگ‌نمایی"
              type="range"
              min={100}
              max={maxZoom * 100}
              value={zoom}
              aria-valuetext={formatNumber(zoom) + ' درصد'}
              style={{ '--fill': (zoom - 100) / (maxZoom - 1) + '%' } as CSSProperties}
              onChange={(event) => adjust(event.currentTarget.valueAsNumber / 100)}
            />
            <button
              type="button"
              aria-label="بزرگ‌تر"
              disabled={zoom >= maxZoom * 100}
              onClick={() => adjust(crop.zoom + 0.1)}
            >
              <Plus size={18} />
            </button>
            <span>{formatNumber(zoom)}٪</span>
          </div>
          <div className={s.tools}>
            <button type="button" onClick={() => setCrop(rotateCrop)}>
              <RotateCw />
              چرخش
            </button>
            <button type="button" aria-pressed={crop.mirrored} onClick={() => setCrop(flipCrop)}>
              <FlipHorizontal2 />
              قرینه
            </button>
            <button type="button" onClick={() => setCrop({ ...crop, x: 0, y: 0, zoom: 1, fit: !crop.fit })}>
              {crop.fit ? <Crop /> : <Maximize />}
              {crop.fit ? 'پر کردن' : 'عکس کامل'}
            </button>
            <button type="button" onClick={() => setCrop(initialCrop(kind === 'logo'))}>
              <RotateCcw />
              بازنشانی
            </button>
          </div>
        </fieldset>
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        <div className={s.actions}>
          <button type="button" className={s.confirm} disabled={!source || busy} onClick={apply}>
            {busy ? (
              'در حال ذخیره…'
            ) : (
              <>
                <Check size={18} />
                {confirm}
              </>
            )}
          </button>
          <button type="button" onClick={close} disabled={busy}>
            انصراف
          </button>
        </div>
      </div>
    </Modal>
  )
}

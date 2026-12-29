'use client'

import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CircleAlert, X, type LucideIcon } from 'lucide-react'
import { Modal } from './Modal'
import s from './ConfirmDialog.module.css'

export type Confirmation = {
  title: string
  description: ReactNode
  preview?: ReactNode
  confirmLabel: string
  icon?: LucideIcon
  danger?: boolean
  onConfirm: () => void | Promise<void>
}

type Props = Confirmation & { busy?: boolean; onCancel: () => void }

export function ConfirmDialog({
  title,
  description,
  preview,
  confirmLabel,
  icon: Icon = CircleAlert,
  danger,
  busy = false,
  onCancel,
  onConfirm,
}: Props) {
  const titleId = useId()
  const descriptionId = useId()
  const cancel = useRef<HTMLButtonElement>(null)
  const locked = useRef(false)
  useLayoutEffect(() => {
    cancel.current?.focus({ preventScroll: true })
  }, [])

  function dismiss() {
    if (!busy && !locked.current) onCancel()
  }

  async function confirm() {
    // Two activations can arrive before React has disabled the button.
    if (busy || locked.current) return
    locked.current = true
    try {
      await onConfirm()
    } finally {
      locked.current = false
    }
  }

  return createPortal(
    <Modal
      role="alertdialog"
      titleId={titleId}
      descriptionId={descriptionId}
      className={s.dialog}
      busy={busy}
      onClose={dismiss}
    >
      <div className={s.body} data-danger={danger}>
        <div className={s.heading}>
          <span className={s.icon}>
            <Icon size={23} aria-hidden />
          </span>
          <h2 id={titleId}>{title}</h2>
          <button className={s.close} type="button" disabled={busy} onClick={dismiss} aria-label="بستن">
            <X size={19} aria-hidden />
          </button>
        </div>
        <p className={s.description} id={descriptionId}>
          {description}
        </p>
        {preview && (
          <div className={s.preview} data-scroll-area dir="auto" tabIndex={0}>
            {preview}
          </div>
        )}
        <div className={s.actions}>
          <button type="button" className={s.cancel} ref={cancel} disabled={busy} onClick={dismiss}>
            انصراف
          </button>
          <button type="button" className={s.confirm} disabled={busy} onClick={confirm}>
            {busy ? 'در حال انجام…' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>,
    document.body,
  )
}

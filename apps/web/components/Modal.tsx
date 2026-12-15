'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'

type ModalProps = {
  className: string
  titleId: string
  descriptionId?: string
  role?: 'dialog' | 'alertdialog'
  busy: boolean
  onClose: () => void
  children: ReactNode
}

export function Modal({ className, titleId, descriptionId, role, busy, onClose, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.showModal()
    return () => {
      dialog.close()
      document.body.style.overflow = overflow
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={className}
      role={role}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
      onClick={(event) => {
        if (busy || event.target !== event.currentTarget) return
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom)
          onClose()
      }}
    >
      {children}
    </dialog>
  )
}

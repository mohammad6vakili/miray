'use client'

import { createContext, useContext, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import m from './Modal.module.css'

// Keep the dashboard presentation for confirmations portalled to document.body.
export const MobileSheets = createContext(false)

type ModalProps = {
  className: string
  style?: CSSProperties
  titleId: string
  descriptionId?: string
  role?: 'dialog' | 'alertdialog'
  busy: boolean
  onClose: () => void
  children: ReactNode
}

export function Modal({
  className,
  style,
  titleId,
  descriptionId,
  role,
  busy,
  onClose,
  children,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const sheets = useContext(MobileSheets)
  const start = useRef(0)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      style={style}
      className={sheets ? className + ' ' + m.sheet : className}
      role={role}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-busy={busy}
      onCancel={(event) => {
        // A portalled confirmation can bubble its cancel event to the underlying dialog.
        if (event.target !== event.currentTarget) return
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
      {sheets && (
        <div
          className={m.handle}
          aria-hidden
          onPointerDown={(event) => {
            if (busy || !event.isPrimary || event.button !== 0) return
            start.current = event.clientY
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={(event) => {
            if (busy || !event.currentTarget.hasPointerCapture(event.pointerId)) return
            const distance = Math.max(0, event.clientY - start.current)
            ref.current!.style.translate = '0 ' + distance + 'px'
          }}
          onPointerUp={(event) => {
            if (busy || !event.currentTarget.hasPointerCapture(event.pointerId)) return
            if (event.clientY - start.current > 64) onClose()
          }}
          onLostPointerCapture={() => {
            ref.current?.style.removeProperty('translate')
          }}
        />
      )}
      {children}
    </dialog>
  )
}

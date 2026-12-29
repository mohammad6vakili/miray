'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, CircleAlert, X } from 'lucide-react'
import { englishDigits, toastEvent } from '@/lib/api'
import styles from './Controls.module.css'

export { toast } from '@/lib/api'

export const validation = {
  phone(value: string) {
    if (!value.trim()) return 'شماره موبایل را وارد کنید.'
    const phone = englishDigits(value)
      .replace(/[\s()-]/g, '')
      .replace(/^(?:\+98|0098)/, '0')
    return /^09\d{9}$/.test(phone) ? '' : 'شماره موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود.'
  },
  required(value: string, label: string, min = 1) {
    const text = value.trim()
    if (!text) return label + ' را وارد کنید.'
    return Array.from(text).length < min ? label + ' را کامل وارد کنید.' : ''
  },
}

export function FieldError({ message, id }: { message?: string; id?: string }) {
  if (!message) return null
  return (
    <span id={id} className={styles.error} role="alert">
      {message}
    </span>
  )
}

function toastTarget() {
  // Disabling a submit button can return focus to the body. Nested dialogs
  // are portalled after their parents, which are inert until the child closes.
  return (
    document.activeElement?.closest('dialog[open]') ||
    Array.from(document.querySelectorAll('dialog[open]')).at(-1) ||
    document.body
  )
}

export function ToastHost() {
  const [alert, setAlert] = useState<{ message: string; target: Element } | null>(null)
  const notice = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let timer: number
    function notify(event: Event) {
      window.clearTimeout(timer)
      const { detail: message } = event as CustomEvent<string | null>
      if (!message) return setAlert(null)
      setAlert({
        message,
        target: toastTarget(),
      })
      timer = window.setTimeout(() => setAlert(null), 4600)
    }
    window.addEventListener(toastEvent, notify)
    return () => {
      window.removeEventListener(toastEvent, notify)
      window.clearTimeout(timer)
    }
  }, [])

  // A native modal is above the entire document, including fixed elements.
  // Keep the alert in its focus scope and place it on the browser's top layer.
  useLayoutEffect(() => {
    // An error can also close the dialog in the same render, e.g. when a salon address is taken.
    if (alert && !alert.target.isConnected) {
      setAlert({ ...alert, target: toastTarget() })
      return
    }
    const node = notice.current
    if (node?.isConnected && node.showPopover && !node.matches(':popover-open')) node.showPopover()
  }, [alert])

  if (!alert) return null
  return createPortal(
    <div ref={notice} className={styles.toast} popover="manual">
      <CircleAlert size={19} aria-hidden />
      <span role="alert">{alert.message}</span>
      <button type="button" aria-label="بستن پیام" onClick={() => setAlert(null)}>
        <X size={17} />
      </button>
    </div>,
    alert.target,
  )
}

type SelectProps = {
  label: string
  value: string
  options: readonly { value: string; label: string }[]
  onChange: (value: string) => void
  name?: string
  disabled?: boolean
  className?: string
  error?: string
}

export function Select({ label, value, options, onChange, name, disabled, className, error }: SelectProps) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const selected = options.findIndex((item) => item.value === value)
  const [highlight, setHighlight] = useState(0)
  const [open, setOpen] = useState(false)
  const expanded = open && !disabled && options.length > 0

  useLayoutEffect(() => {
    const anchor = button.current
    const popup = menu.current
    if (!expanded || !anchor || !popup) return

    function position() {
      if (!anchor || !popup) return
      const rect = anchor.getBoundingClientRect()
      const roomAbove = rect.top - 14
      const roomBelow = window.innerHeight - rect.bottom - 14
      const upwards = roomBelow < Math.min(280, popup.scrollHeight + 2) && roomAbove > roomBelow
      const width = Math.min(window.innerWidth - 20, Math.max(rect.width, 140))
      popup.style.width = width + 'px'
      popup.style.left = Math.max(10, Math.min(rect.right - width, window.innerWidth - width - 10)) + 'px'
      popup.style.maxHeight = Math.min(280, Math.max(0, upwards ? roomAbove : roomBelow)) + 'px'
      popup.style.top = (upwards ? rect.top - popup.offsetHeight - 6 : rect.bottom + 6) + 'px'
    }
    function dismiss(event: PointerEvent) {
      const target = event.target as Node
      if (!anchor?.contains(target) && !popup?.contains(target)) setOpen(false)
    }
    position()
    window.addEventListener('resize', position)
    document.addEventListener('scroll', position, true)
    document.addEventListener('pointerdown', dismiss, true)
    return () => {
      window.removeEventListener('resize', position)
      document.removeEventListener('scroll', position, true)
      document.removeEventListener('pointerdown', dismiss, true)
    }
  }, [expanded, options.length])

  useLayoutEffect(() => {
    if (expanded) menu.current?.children[highlight]?.scrollIntoView({ block: 'nearest' })
  }, [expanded, highlight])

  function show() {
    setHighlight(Math.max(0, selected))
    setOpen(true)
  }
  function choose(index: number) {
    setOpen(false)
    button.current?.focus({ preventScroll: true })
    if (options[index] && index !== selected) onChange(options[index].value)
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        if (!expanded) show()
        else
          setHighlight((i) =>
            Math.max(0, Math.min(options.length - 1, i + (event.key === 'ArrowDown' ? 1 : -1))),
          )
        break
      case 'Enter':
      case ' ':
        if (expanded) choose(highlight)
        else show()
        break
      case 'Home':
      case 'End':
        if (!expanded) return
        setHighlight(event.key === 'Home' ? 0 : options.length - 1)
        break
      case 'Escape':
        if (!expanded) return
        setOpen(false)
        break
      default:
        return
    }
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <span className={[styles.wrapper, className].filter(Boolean).join(' ')}>
      {name && <input type="hidden" disabled={disabled} name={name} value={value} />}
      <button
        type="button"
        role="combobox"
        ref={button}
        className={styles.trigger}
        disabled={disabled || !options.length}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        aria-activedescendant={expanded ? id + '-' + highlight : undefined}
        aria-invalid={!!error}
        aria-describedby={error ? id + '-error' : undefined}
        onClick={() => (expanded ? setOpen(false) : show())}
        onKeyDown={keyDown}
        onBlur={() => setOpen(false)}
      >
        <span>{options[selected]?.label ?? 'انتخاب کنید'}</span>
        <ChevronDown size={17} strokeWidth={1.8} aria-hidden />
      </button>
      <FieldError id={id + '-error'} message={error} />
      {expanded &&
        createPortal(
          <div
            className={styles.menu}
            ref={menu}
            role="listbox"
            id={id}
            aria-label={label}
            onMouseDown={(event) => event.preventDefault()}
          >
            {options.map((item, index) => (
              <div
                key={item.value}
                id={id + '-' + index}
                role="option"
                className={styles.option}
                data-highlight={highlight === index}
                aria-selected={index === selected}
                onPointerMove={() => setHighlight(index)}
                onClick={() => choose(index)}
              >
                {item.label}
                {index === selected && <Check size={17} strokeWidth={2.3} aria-hidden />}
              </div>
            ))}
          </div>,
          button.current?.closest('dialog') || document.body,
        )}
    </span>
  )
}

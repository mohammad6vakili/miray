'use client'

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, CircleAlert, Search, X } from 'lucide-react'
import { englishDigits, toastEvent } from '@/lib/api'
import { normalizePhone } from '@/lib/numbers'
import { Input } from './Inputs'
import styles from './Controls.module.css'

export { toast } from '@/lib/api'

export const validation = {
  phone(value: string) {
    if (!value.trim()) return 'شماره موبایل را وارد کنید.'
    const phone = normalizePhone(value)
    return /^09\d{9}$/.test(phone) ? '' : 'شماره موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود.'
  },
  required(value: string, label: string, min = 1) {
    const text = value.trim()
    if (!text) return label + ' را وارد کنید.'
    return Array.from(text).length < min ? label + ' را کامل وارد کنید.' : ''
  },
  passwordConfirmation(value: string, password: string) {
    if (!value) return 'رمز عبور جدید را دوباره وارد کنید.'
    return value === password ? '' : 'تکرار رمز عبور باید با رمز جدید یکسان باشد.'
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

type SelectOption = {
  value: string
  label: string
  selectedLabel?: string
  icon?: ReactNode
  keywords?: string
}

type SelectProps = {
  label: string
  value: string
  options: readonly SelectOption[]
  onChange: (value: string) => void
  name?: string
  disabled?: boolean
  className?: string
  error?: string
  placeholder?: string
  searchPlaceholder?: string
  clearable?: boolean
  required?: boolean
}

function searchText(value: string) {
  return englishDigits(value)
    .toLowerCase()
    .replace(/[آأإ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\s\u0640\u064b-\u065f\u200c\u200d-]/g, '')
}

function OptionLabel({ item }: { item: SelectOption }) {
  return (
    <span className={styles.choice}>
      {item.icon && (
        <span aria-hidden className={styles.icon}>
          {item.icon}
        </span>
      )}
      <span>{item.label}</span>
    </span>
  )
}

export function Select({
  label,
  value,
  options,
  onChange,
  name,
  disabled,
  className,
  error,
  placeholder = 'انتخاب کنید',
  searchPlaceholder,
  clearable,
  required,
}: SelectProps) {
  const id = useId()
  const trigger = useRef<HTMLInputElement | HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const selected = options.find((item) => item.value === value)
  const [highlight, setHighlight] = useState(0)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const expanded = open && !disabled && options.length > 0
  const filter = expanded && searchPlaceholder && searchText(query)
  const items = filter
    ? options.filter((item) => searchText(item.label + ' ' + (item.keywords ?? '')).includes(filter))
    : options

  useLayoutEffect(() => {
    const anchor = trigger.current
    const popup = menu.current
    if (!expanded || !anchor || !popup) return
    const viewport = window.visualViewport

    function position() {
      if (!anchor || !popup) return
      const rect = anchor.getBoundingClientRect()
      const top = viewport?.offsetTop ?? 0
      const roomAbove = rect.top - top - 14
      const roomBelow = top + (viewport?.height ?? window.innerHeight) - rect.bottom - 14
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
    viewport?.addEventListener('resize', position)
    viewport?.addEventListener('scroll', position)
    document.addEventListener('scroll', position, true)
    document.addEventListener('pointerdown', dismiss, true)
    return () => {
      window.removeEventListener('resize', position)
      viewport?.removeEventListener('resize', position)
      viewport?.removeEventListener('scroll', position)
      document.removeEventListener('scroll', position, true)
      document.removeEventListener('pointerdown', dismiss, true)
    }
  }, [expanded, items.length])

  useLayoutEffect(() => {
    const popup = menu.current
    const item = popup?.children[highlight] as HTMLElement | undefined
    if (!expanded || !popup || !item) return
    // Keep the active option visible without moving the parent dialog.
    const bottom = item.offsetTop + item.offsetHeight
    if (item.offsetTop < popup.scrollTop) popup.scrollTop = item.offsetTop
    else if (bottom > popup.scrollTop + popup.clientHeight) popup.scrollTop = bottom - popup.clientHeight
  }, [expanded, highlight, query])

  function show() {
    setQuery('')
    setHighlight(selected ? options.indexOf(selected) : 0)
    setOpen(true)
  }
  function choose(index: number) {
    const item = items[index]
    if (!item) return
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
    if (item.value !== value) onChange(item.value)
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement | HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        if (!expanded) show()
        else
          setHighlight((i) =>
            Math.max(0, Math.min(items.length - 1, i + (event.key === 'ArrowDown' ? 1 : -1))),
          )
        break
      case ' ':
      case 'Enter':
        if (event.key === ' ' && expanded && searchPlaceholder) return
        if (expanded) choose(highlight)
        else show()
        break
      case 'Home':
      case 'End':
        if (!expanded || searchPlaceholder) return
        setHighlight(event.key === 'Home' ? 0 : items.length - 1)
        break
      case 'Escape':
        if (!expanded) return
        setOpen(false)
        break
      default:
        if (
          !expanded &&
          event.currentTarget instanceof HTMLInputElement &&
          (event.key.length === 1 || event.key === 'Backspace' || event.key === 'Delete') &&
          !event.ctrlKey &&
          !event.metaKey
        ) {
          event.currentTarget.select()
        }
        return
    }
    event.preventDefault()
    event.stopPropagation()
  }

  const control = {
    role: 'combobox',
    ref: (node: HTMLButtonElement | HTMLInputElement | null) => {
      trigger.current = node
    },
    className: styles.trigger,
    disabled: disabled || !options.length,
    'aria-label': label,
    'aria-haspopup': 'listbox' as const,
    'aria-expanded': expanded,
    'aria-controls': expanded ? id : undefined,
    'aria-activedescendant': expanded && items[highlight] ? id + '-' + highlight : undefined,
    'aria-invalid': !!error,
    'aria-required': required || undefined,
    'aria-describedby': error ? id + '-error' : undefined,
    onKeyDown: keyDown,
    onBlur: () => setOpen(false),
  }
  const chevron = <ChevronDown className={styles.chevron} size={17} strokeWidth={1.8} aria-hidden />

  return (
    <span className={[styles.wrapper, className].filter(Boolean).join(' ')}>
      {name && <input type="hidden" disabled={disabled} name={name} value={value} />}
      {searchPlaceholder ? (
        <span className={styles.search}>
          <Input
            {...control}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-autocomplete="list"
            placeholder={expanded ? searchPlaceholder : placeholder}
            value={expanded ? query : (selected?.selectedLabel ?? selected?.label ?? '')}
            onFocus={(event) => event.currentTarget.select()}
            onClick={() => {
              if (!expanded) show()
              else if (!query) setOpen(false)
            }}
            onChange={(event) => {
              setQuery(event.currentTarget.value)
              setHighlight(0)
              setOpen(true)
            }}
          />
          {clearable && selected && !expanded ? (
            <button
              type="button"
              className={styles.clear}
              disabled={disabled}
              aria-label={'پاک کردن ' + label}
              onClick={() => {
                onChange('')
                trigger.current?.focus({ preventScroll: true })
              }}
            >
              <X size={15} aria-hidden />
            </button>
          ) : (
            <span aria-hidden className={styles.icon}>
              {(!expanded && selected?.icon) || <Search size={17} />}
            </span>
          )}
          {chevron}
        </span>
      ) : (
        <button {...control} type="button" onClick={() => (expanded ? setOpen(false) : show())}>
          {selected ? <OptionLabel item={selected} /> : <span>{placeholder}</span>}
          {chevron}
        </button>
      )}
      <FieldError id={id + '-error'} message={error} />
      {expanded &&
        createPortal(
          <div
            className={styles.menu}
            data-scroll-area
            ref={menu}
            role="listbox"
            id={id}
            aria-label={label}
            onMouseDown={(event) => event.preventDefault()}
          >
            {!items.length && (
              <div role="status" className={styles.empty}>
                نتیجه‌ای پیدا نشد.
              </div>
            )}
            {items.map((item, index) => (
              <div
                key={item.value}
                id={id + '-' + index}
                role="option"
                className={styles.option}
                data-highlight={highlight === index}
                aria-selected={item.value === value}
                onPointerMove={(event) => {
                  if (event.pointerType === 'mouse') setHighlight(index)
                }}
                onClick={() => choose(index)}
              >
                <OptionLabel item={item} />
                {item.value === value && <Check size={17} strokeWidth={2.3} aria-hidden />}
              </div>
            ))}
          </div>,
          trigger.current?.closest('dialog') || document.body,
        )}
    </span>
  )
}

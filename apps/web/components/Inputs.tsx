'use client'

import { useLayoutEffect, useRef, type ComponentPropsWithRef, type InputHTMLAttributes } from 'react'
import { OverlayScrollbars } from 'overlayscrollbars'
import { editToman, englishDigits, formatNumber, persianDigits } from '@/lib/numbers'

type TextProps<T> = Pick<InputHTMLAttributes<T>, 'value' | 'defaultValue' | 'placeholder' | 'onChange'>

function display(value: TextProps<HTMLInputElement>['value']) {
  return typeof value === 'string' || typeof value === 'number' ? persianDigits(String(value)) : value
}

function localized<T extends HTMLInputElement | HTMLTextAreaElement>(props: TextProps<T>): TextProps<T> {
  return {
    value: display(props.value),
    defaultValue: display(props.defaultValue),
    placeholder: props.placeholder && persianDigits(props.placeholder),
    onChange(event) {
      const field = event.currentTarget
      const text = persianDigits(field.value)
      if (text !== field.value) {
        // Each digit occupies one character, so the original selection still applies.
        const { selectionStart, selectionEnd } = field
        field.value = text
        if (selectionStart !== null && selectionEnd !== null)
          field.setSelectionRange(selectionStart, selectionEnd)
      }
      props.onChange?.(event)
    },
  }
}

type InputProps = Omit<ComponentPropsWithRef<'input'>, 'type'> & { type?: 'text' | 'tel' | 'search' }

export function Input(props: InputProps) {
  return <input {...props} {...localized<HTMLInputElement>(props)} />
}

export function Textarea(props: ComponentPropsWithRef<'textarea'>) {
  const area = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const field = area.current?.querySelector('textarea')
    if (field) OverlayScrollbars(field)?.update()
  }, [props.value])

  return (
    <span ref={area} data-scroll-area="textarea">
      <textarea {...props} {...localized<HTMLTextAreaElement>(props)} />
    </span>
  )
}

// Browser addresses must keep ASCII digits when copied, including a partial selection.
export function AddressInput(props: InputProps) {
  return (
    <Input
      {...props}
      dir="ltr"
      onCopy={(event) => {
        const { value, selectionStart, selectionEnd } = event.currentTarget
        if (selectionStart === null || selectionEnd === null || selectionStart === selectionEnd) return
        event.clipboardData.setData('text/plain', englishDigits(value.slice(selectionStart, selectionEnd)))
        event.preventDefault()
      }}
    />
  )
}

type TomanInputProps = Omit<
  InputProps,
  'type' | 'dir' | 'inputMode' | 'value' | 'defaultValue' | 'onChange'
> & {
  value: number | null
  onValueChange: (amountToman: number | null) => void
}

export function TomanInput({ value, onValueChange, name, ...props }: TomanInputProps) {
  return (
    <>
      <Input
        {...props}
        inputMode="numeric"
        dir="ltr"
        value={value === null ? '' : formatNumber(value)}
        onChange={(event) => {
          const field = event.currentTarget
          const next = editToman(
            field.value,
            field.selectionStart ?? field.value.length,
            value,
            (event.nativeEvent as InputEvent).inputType,
          )
          if (!next) return
          field.value = next.display
          field.setSelectionRange(next.caret, next.caret)
          onValueChange(next.value)
        }}
      />
      {name && (
        <input type="hidden" form={props.form} name={name} value={value ?? ''} disabled={props.disabled} />
      )}
    </>
  )
}

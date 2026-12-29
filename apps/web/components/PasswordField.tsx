'use client'

import { useId, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import s from './PasswordField.module.css'

type Props = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'id'> & {
  label?: string
  message?: ReactNode
  hint?: string
}

export function PasswordField({ label = 'رمز عبور', message, hint, ...input }: Props) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <div className={s.field}>
      <label htmlFor={id}>{label}</label>
      <div className={s.entry}>
        <input
          {...input}
          id={id}
          type={visible ? 'text' : 'password'}
          dir="ltr"
          spellCheck={false}
          autoCapitalize="none"
          maxLength={128}
          aria-describedby={input['aria-describedby'] ?? (hint ? id + '-hint' : undefined)}
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          disabled={input.disabled || input.readOnly}
          aria-label={visible ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
          aria-controls={id}
        >
          <Icon size={17} aria-hidden />
        </button>
      </div>
      {message}
      {hint && <small id={id + '-hint'}>{hint}</small>}
    </div>
  )
}

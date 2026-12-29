import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { Ref } from 'react'
import styles from './BackLink.module.css'

export type BackDestination = { href: string; label: string }

export function BackLink({ href, label }: BackDestination) {
  return (
    <Link className={styles.back} href={href} aria-label={label} title={label}>
      <ArrowRight size={20} aria-hidden />
    </Link>
  )
}

export type BackAction = {
  label: string
  onClick: () => void
  disabled?: boolean
  ref?: Ref<HTMLButtonElement>
}

export function BackButton({ label, text, ...props }: BackAction & { text?: string }) {
  return (
    <button
      type="button"
      className={text ? styles.previous : styles.back}
      aria-label={label}
      title={label}
      {...props}
    >
      <ArrowRight size={text ? 17 : 20} aria-hidden />
      {text}
    </button>
  )
}

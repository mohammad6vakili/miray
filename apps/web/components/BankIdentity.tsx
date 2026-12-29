import { Landmark } from 'lucide-react'
import { findBank, persianDigits } from '@/lib/api'
import styles from './BankIdentity.module.css'

export function BankLogo({ bank, size = 24 }: { bank: string; size?: number }) {
  const match = findBank(bank)
  // Older accounts may have a free-form bank name.
  if (!match) return <Landmark size={size} aria-hidden />
  return <img className={styles.logo} src={'/banks/' + match.id + '.svg'} alt="" width={size} height={size} />
}

export function BankName({ bank, size = 22 }: { bank: string; size?: number }) {
  return (
    <span className={styles.bank}>
      <BankLogo bank={bank} size={size} />
      {bank}
    </span>
  )
}

export function MaskedCard({ last4 }: { last4: string }) {
  return (
    <bdi dir="ltr" className={styles.card} aria-label={'کارت با چهار رقم پایانی ' + persianDigits(last4)}>
      •••• {persianDigits(last4)}
    </bdi>
  )
}

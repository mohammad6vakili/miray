import { persianDigits } from '@/lib/api'
import { fa } from '../shared'
import w from './Wallet.module.css'

export const money = (value: number) => fa(value) + ' تومان'

export function Iban({ value }: { value: string }) {
  return (
    <bdi dir="ltr" className={w.iban}>
      {persianDigits(value.replace(/(.{4})(?=.)/g, '$1 '))}
    </bdi>
  )
}

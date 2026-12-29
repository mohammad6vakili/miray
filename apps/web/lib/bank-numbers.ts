import { normalizeCardNumber, normalizeIban } from '../../../packages/contracts'
import { persianDigits } from './numbers'

export type BankNumberKind = 'cardNumber' | 'iban'

export function formatBankNumber(kind: BankNumberKind, digits: string) {
  // IR is a fixed prefix in the input, but counts towards the first group of four.
  const prefix = kind === 'iban' ? 'IR' : ''
  return persianDigits((prefix + digits).replace(/(.{4})(?=.)/g, '$1 ').slice(prefix.length))
}

export function editBankNumber(
  kind: BankNumberKind,
  value: string,
  caret: number,
  previous: string,
  inputType?: string,
) {
  const clean = (text: string) => (kind === 'iban' ? normalizeIban(text).slice(2) : normalizeCardNumber(text))
  let digits = clean(value)
  if (!/^\d*$/.test(digits)) return null
  let before = clean(value.slice(0, caret)).length
  if (digits === previous) {
    // Deleting an automatic separator should also delete the adjacent digit.
    if (inputType === 'deleteContentBackward' && before > 0) {
      digits = digits.slice(0, before - 1) + digits.slice(before)
      before--
    } else if (inputType === 'deleteContentForward') {
      digits = digits.slice(0, before) + digits.slice(before + 1)
    }
  }
  return { digits, caret: formatBankNumber(kind, digits.slice(0, before)).length }
}

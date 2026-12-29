export function englishDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15))
}

export function normalizePhone(value: string) {
  return englishDigits(value)
    .replace(/[\s()-]/g, '')
    .replace(/^(?:\+98|0098)/, '0')
}

export function persianDigits(value: string) {
  return value.replace(/[0-9٠-٩]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[digit.charCodeAt(0) & 15])
}

const numberFormat = new Intl.NumberFormat('fa-IR')
export const formatNumber = (value: number) => numberFormat.format(value)

// Accept only whole tomans. Don't turn a negative or fractional paste into a different charge.
export function editToman(text: string, caret: number, previous: number | null, inputType?: string) {
  const normalized = englishDigits(text)
  // An ASCII comma can also be a decimal mark. Only accept it in complete thousands groups.
  if (normalized.includes(',') && !/^\d{1,3}(?:,\d{3})+$/.test(normalized.trim())) return
  const plain = (s: string) => s.replace(/[٬,\s]/g, '')
  let digits = plain(normalized)
  if (!/^\d*$/.test(digits)) return
  let before = plain(normalized.slice(0, caret)).length

  // Deleting only a grouping separator would otherwise put it back and trap the cursor.
  if (digits === String(previous)) {
    if (inputType === 'deleteContentBackward') {
      digits = digits.slice(0, before - 1) + digits.slice(before)
      before--
    } else if (inputType === 'deleteContentForward') {
      digits = digits.slice(0, before) + digits.slice(before + 1)
    }
  }

  if (!digits) return { value: null, display: '', caret: 0 }
  const value = Number(digits)
  if (!Number.isSafeInteger(value)) return
  const display = formatNumber(value)
  const after = digits.length - before
  const position = Math.max(0, display.length - after - Math.floor(after / 3))
  return { value, display, caret: position }
}

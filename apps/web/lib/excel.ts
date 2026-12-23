import { excelContentType } from '../../../packages/contracts'

export { excelContentType }

/** Only accept plain workbook names from the API, never a path or a different extension. */
export function excelFilename(headers: Headers) {
  const type = headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (type !== excelContentType) return null
  const disposition = headers.get('content-disposition') || ''
  const file = /^attachment;\s*filename="?([a-z0-9][a-z0-9_-]{0,120}\.xlsx)"?$/i.exec(disposition)
  return file?.[1] || 'miray-report.xlsx'
}

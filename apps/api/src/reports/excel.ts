import ExcelJS, { type Cell, type Worksheet } from 'exceljs'
import { StreamableFile } from '@nestjs/common'
import { excelContentType } from '../../../../packages/contracts/index.js'

const zone = 'Asia/Tehran'
const bannerColumns = 8
const day = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const time = new Intl.DateTimeFormat('fa-IR', {
  timeZone: zone,
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

export function jalali(value: string | Date | null) {
  if (!value) return null
  const instant = new Date(value)
  return date.format(instant) + '   ' + time.format(instant)
}

export const colors = {
  brand: 'FF9C0041',
  dark: 'FF46152B',
  ink: 'FF2A2430',
  muted: 'FF615660',
  light: 'FFFFF0F6',
  paper: 'FFFFFFFF',
  stripe: 'FFF8F7FA',
  green: 'FF08604B',
  mint: 'FFE4F7F0',
}
export const numberFormat = '#,##0;[Red](#,##0);0'
type Value = string | number | Date | null

// Only literal values enter the sheet. User input never becomes a formula or hyperlink.
export function write(
  cell: Cell,
  value: Value,
  options: {
    fill?: string
    color?: string
    bold?: boolean
    size?: number
    format?: string
    right?: boolean
  } = {},
) {
  const { fill = colors.paper, color = colors.ink, bold = false, size = 11, format, right = false } = options
  cell.value = value
  cell.font = { name: 'Tahoma', size, bold, color: { argb: color } }
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } }
  cell.alignment = {
    vertical: 'middle',
    horizontal: right ? 'right' : 'center',
    indent: right ? 1 : 0,
    readingOrder: format === '@' || value instanceof Date ? 'ltr' : 'rtl',
    wrapText: !format,
  }
  if (format) cell.numFmt = format
}

export function band(
  sheet: Worksheet,
  row: number,
  first: number,
  last: number,
  value: Value,
  options: Parameters<typeof write>[2],
) {
  if (first !== last) sheet.mergeCells(row, first, row, last)
  write(sheet.getCell(row, first), value, options)
}

export function header(sheet: Worksheet, row: number, labels: string[]) {
  sheet.getRow(row).height = 34
  labels.forEach((label, i) =>
    write(sheet.getCell(row, i + 1), label, { bold: true, fill: colors.brand, color: colors.paper }),
  )
}

export type ReportColumn<T> = {
  label: string
  width: number
  value: (record: T, index: number) => Value
  format?: string
  highlight?: (record: T) => { color: string; fill: string }
}

export class ExcelReport {
  private readonly book = new ExcelJS.Workbook()

  constructor(
    private readonly salonName: string,
    private readonly created: Date,
    title: string,
    private readonly caption = 'مبالغ به تومان   •   زمان‌ها به وقت تهران',
  ) {
    this.book.creator = 'میرای'
    this.book.created = created
    this.book.title = title
  }

  sheet(name: string, title: string, widths: number[], freeze = 0) {
    const sheet = this.book.addWorksheet(name, {
      properties: { defaultRowHeight: 26, tabColor: { argb: freeze ? colors.dark : colors.brand } },
      views: [
        {
          rightToLeft: true,
          showGridLines: false,
          zoomScale: 90,
          ...(freeze ? { state: 'frozen' as const, xSplit: 2, ySplit: freeze } : {}),
        },
      ],
      pageSetup: {
        orientation: 'landscape',
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        horizontalCentered: true,
        margins: { top: 0.45, bottom: 0.55, left: 0.3, right: 0.3, header: 0.2, footer: 0.25 },
      },
      headerFooter: { oddFooter: '&Rمیرای&C&P / &N&L&A' },
    })
    sheet.columns = widths.map((width) => ({ width }))
    const end = Math.min(bannerColumns, Math.max(4, widths.length))
    for (let i = widths.length + 1; i <= end; i++) sheet.getColumn(i).width = 24
    sheet.getRow(1).height = 40
    band(sheet, 1, 1, 2, 'میرای', { bold: true, size: 16, color: colors.paper, fill: colors.brand })
    band(sheet, 1, 3, end, title, {
      bold: true,
      size: 15,
      right: true,
      color: colors.paper,
      fill: colors.dark,
    })
    sheet.getRow(2).height = this.salonName.length > 55 ? 48 : 32
    band(sheet, 2, 1, end, this.salonName, {
      bold: true,
      size: 13,
      right: true,
      fill: colors.light,
      color: colors.brand,
    })
    const half = Math.ceil(end / 2)
    band(sheet, 3, 1, half, 'زمان گزارش   ' + jalali(this.created), {
      color: colors.muted,
      right: true,
      size: 10,
    })
    band(sheet, 3, half + 1, end, this.caption, {
      color: colors.muted,
      size: 10,
    })
    return sheet
  }

  table<T>(name: string, title: string, columns: ReportColumn<T>[], records: T[]) {
    const labels = 4
    const sheet = this.sheet(
      name,
      title,
      columns.map((c) => c.width),
      labels,
    )
    header(
      sheet,
      labels,
      columns.map((c) => c.label),
    )
    sheet.pageSetup.printTitlesRow = '1:4'
    sheet.autoFilter = {
      from: { row: labels, column: 1 },
      to: { row: labels + records.length, column: columns.length },
    }
    records.forEach((record, i) => {
      const row = sheet.getRow(i + labels + 1)
      columns.forEach((column, j) => {
        write(row.getCell(j + 1), column.value(record, i), {
          fill: i % 2 ? colors.stripe : colors.paper,
          format: column.format,
          ...column.highlight?.(record),
        })
      })
    })
    if (!records.length)
      band(sheet, labels + 1, 1, Math.min(columns.length, bannerColumns), 'هنوز موردی ثبت نشده است.', {
        fill: colors.stripe,
        color: colors.muted,
      })
    return sheet
  }

  async file(key: string) {
    if (!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(key)) throw new Error('Invalid report name')
    const filename = 'miray-' + key + '-' + day.format(this.created) + '.xlsx'
    const buffer = await this.book.xlsx.writeBuffer()
    return new StreamableFile(Buffer.from(buffer), {
      type: excelContentType,
      disposition: `attachment; filename="${filename}"`,
    })
  }
}

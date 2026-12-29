import { plans, type Payment, type Plan, type Salon } from '../../../../packages/contracts/index.js'
import { band, colors, ExcelReport, header, jalali, numberFormat, write, type ReportColumn } from './excel.js'

const actions = {
  purchase: 'خرید',
  renew: 'تمدید',
  upgrade: 'ارتقا',
  downgrade: 'کاهش پلن',
  grant: 'هدیهٔ میرای',
}
const methods = {
  zarinpal_sandbox: 'زرین‌پال',
  wallet: 'کیف پول سالن',
  credit: 'اعتبار اشتراک',
  admin: 'هدیهٔ میرای',
  test: 'بدون برداشت بانکی',
}
const planName = (plan: Plan | null) => plans.find((p) => p.id === plan)?.name ?? null
const paid = (p: Payment) => (p.refId || p.source === 'wallet' ? p.amount - p.creditUsed : 0)
const returned = (p: Payment) => (p.cancelledAt ? p.amount : 0)

function summary(report: ExcelReport, salon: Salon, payments: Payment[]) {
  const sheet = report.sheet('خلاصه', 'گزارش اشتراک سالن', [16, 14, 14, 18, 19, 18, 20, 18])
  sheet.getRow(4).height = 9
  sheet.getRow(6).height = 33
  const metrics = [
    { label: 'پلن فعلی', value: planName(salon.plan) },
    { label: 'اعتبار تا', value: jalali(salon.expiresAt) },
    { label: 'موجودی اعتبار اشتراک', value: salon.credit },
    { label: 'تعداد تراکنش‌ها', value: payments.length },
  ]
  metrics.forEach(({ label, value }, i) => {
    const col = i * 2 + 1
    const fill = i % 2 ? colors.stripe : colors.light
    band(sheet, 5, col, col + 1, label, { fill, color: colors.muted, size: 10 })
    band(sheet, 6, col, col + 1, value, {
      fill,
      color: colors.brand,
      bold: true,
      size: i === 1 ? 11 : 13,
      format: typeof value === 'number' ? numberFormat : undefined,
    })
  })
  sheet.getRow(7).height = 12
  band(sheet, 8, 1, 8, 'تراکنش‌ها به تفکیک پلن', {
    right: true,
    bold: true,
    color: colors.paper,
    fill: colors.dark,
  })
  header(sheet, 9, [
    'پلن',
    'تعداد ثبت',
    'لغوشده',
    'ارزش کل',
    'اعتبار مصرفی',
    'مبلغ پرداختی',
    'برگشت به اعتبار',
    'ارزش نهایی',
  ])
  function totals(row: number, label: string, entries: Payment[], total = false) {
    const sum = (amount: (p: Payment) => number) => entries.reduce((acc, p) => acc + amount(p), 0)
    const gross = sum((p) => p.amount)
    const refunds = sum(returned)
    const values = [
      label,
      entries.length,
      entries.filter((p) => p.cancelledAt).length,
      gross,
      sum((p) => p.creditUsed),
      sum(paid),
      refunds,
      gross - refunds,
    ]
    values.forEach((value, i) =>
      write(sheet.getCell(row, i + 1), value, {
        fill: total ? colors.light : row % 2 ? colors.stripe : colors.paper,
        color: total ? colors.brand : colors.ink,
        bold: total || i === 0,
        format: i ? numberFormat : undefined,
      }),
    )
  }
  plans.forEach((plan, i) =>
    totals(
      10 + i,
      plan.name,
      payments.filter((p) => p.plan === plan.id),
    ),
  )
  const last = 10 + plans.length
  totals(last, 'جمع کل', payments, true)
  sheet.getRow(last).height = 32
  sheet.getRow(last + 1).height = 12
  const channels = [
    { label: 'پرداخت با زرین‌پال', source: 'zarinpal_sandbox' },
    { label: 'پرداخت با کیف پول', source: 'wallet' },
  ]
  channels.forEach(({ label, source }, i) => {
    const col = i * 4 + 1
    const total = payments.filter((p) => p.source === source).reduce((sum, p) => sum + paid(p), 0)
    band(sheet, last + 2, col, col + 1, label, { fill: colors.light, color: colors.muted })
    band(sheet, last + 2, col + 2, col + 3, total, {
      fill: colors.light,
      color: colors.brand,
      bold: true,
      format: numberFormat,
    })
  })
  const notes = [
    'ارزش نهایی برابر است با ارزش کل اشتراک‌ها پس از کسر دوره‌های لغوشده.',
    'مبلغ پرداختی شامل پرداخت‌های زرین‌پال و کیف پول است. مبالغ لغوشده به اعتبار اشتراک برمی‌گردند.',
    'برای دیدن زمان هر تراکنش و کد پیگیری، برگهٔ «تراکنش‌ها» را باز کنید.',
  ]
  if (salon.scheduled)
    notes.unshift(
      'پلن ' + planName(salon.scheduled.plan) + ' از ' + jalali(salon.scheduled.startsAt) + ' فعال می‌شود.',
    )
  notes.forEach((note, i) =>
    band(sheet, last + 3 + i, 1, 8, note, {
      right: true,
      size: 10,
      color: colors.muted,
      fill: colors.stripe,
    }),
  )
  sheet.pageSetup.fitToHeight = 1
}

export async function subscriptionReport(salon: Salon, payments: Payment[], at: Date) {
  const report = new ExcelReport(salon.name, at, 'گزارش اشتراک سالن')
  summary(report, salon, payments)
  const scheduled = salon.scheduled?.paymentId
  const columns: ReportColumn<Payment>[] = [
    { label: 'ردیف', width: 10, value: (_, i) => i + 1 },
    { label: 'زمان ثبت', width: 27, value: (p) => jalali(p.createdAt) },
    { label: 'نوع تراکنش', width: 18, value: (p) => (p.action ? actions[p.action] : 'اشتراک') },
    { label: 'پلن', width: 16, value: (p) => planName(p.plan) },
    {
      label: 'وضعیت',
      width: 18,
      value: (p) => (p.cancelledAt ? 'لغوشده' : p.id === scheduled ? 'دورهٔ بعد' : 'ثبت‌شده'),
      highlight: (p) =>
        p.cancelledAt
          ? { color: colors.brand, fill: colors.light }
          : p.id === scheduled
            ? { color: 'FF604B88', fill: 'FFF2EFF9' }
            : { color: colors.green, fill: colors.mint },
    },
    { label: 'ارزش اشتراک', width: 20, value: (p) => p.amount, format: numberFormat },
    { label: 'اعتبار مصرفی', width: 20, value: (p) => p.creditUsed, format: numberFormat },
    { label: 'مبلغ پرداختی', width: 20, value: paid, format: numberFormat },
    { label: 'برگشت به اعتبار', width: 22, value: returned, format: numberFormat },
    { label: 'روش ثبت', width: 23, value: (p) => methods[p.source] },
    { label: 'کد پیگیری', width: 27, value: (p) => p.refId, format: '@' },
    { label: 'مدت (ماه)', width: 16, value: (p) => p.months || null },
    { label: 'شروع دوره', width: 27, value: (p) => jalali(p.startsAt) },
    { label: 'پایان دوره', width: 27, value: (p) => jalali(p.expiresAt) },
    { label: 'زمان لغو', width: 27, value: (p) => jalali(p.cancelledAt) },
    { label: 'پلن قبلی', width: 16, value: (p) => planName(p.previousPlan) },
    { label: 'شناسهٔ تراکنش', width: 47, value: (p) => p.id, format: '@' },
  ]

  // Keep the original UTC instants as native Excel dates for calculations.
  // Collapse these columns so the visible dates are always Persian, even outside Excel.
  const dates = { createdAt: 'ثبت', startsAt: 'شروع', expiresAt: 'پایان', cancelledAt: 'لغو' } as const
  const visible = columns.length
  for (const key of Object.keys(dates) as (keyof typeof dates)[]) {
    columns.push({
      label: dates[key] + ' (UTC)',
      width: 28,
      format: 'yyyy-mm-dd hh:mm:ss.000',
      value: (p) => (p[key] ? new Date(p[key]) : null),
    })
  }
  const details = report.table('تراکنش‌ها', 'ریز تراکنش‌های اشتراک', columns, payments)
  details.properties.outlineLevelCol = 1
  for (let i = visible + 1; i <= columns.length; i++) {
    details.getColumn(i).outlineLevel = 1
    details.getColumn(i).hidden = true
  }
  return report.file('subscriptions')
}

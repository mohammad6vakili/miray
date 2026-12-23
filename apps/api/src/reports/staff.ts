import {
  intersectHours,
  staffKindLabels,
  staffRoleLabels,
  type BranchHours,
  type Salon,
  type StaffMember,
  type StaffRoster,
} from '../../../../packages/contracts/index.js'
import { colors, ExcelReport } from './excel.js'

const weekdays = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']
const persianDate = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function shifts(day: BranchHours[number] | null) {
  if (day === null) return 'تعیین نشده'
  if (day.length === 0) return 'تعطیل'
  return day
    .map(({ start, end }) => start + ' تا ' + end)
    .join('\n')
    .replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
}

export async function staffReport(salon: Salon, roster: StaffRoster, at: Date) {
  const title = 'گزارش کارکنان و خدمت‌دهندگان'
  const report = new ExcelReport(salon.name, at, title, 'تاریخ‌ها شمسی   •   ساعت‌ها به وقت تهران')
  const { members, branches } = roster
  const byId = new Map(branches.map((branch) => [branch.id, branch]))
  const people = report.table<StaffMember>(
    'کارکنان',
    title,
    [
      { label: 'ردیف', width: 9, value: (_, i) => i + 1 },
      { label: 'نام و نام خانوادگی', width: 30, value: (m) => m.name },
      { label: 'شماره موبایل', width: 20, value: (m) => m.phone, format: '@' },
      { label: 'نوع همکاری', width: 20, value: (m) => staffKindLabels[m.kind] },
      { label: 'تخصص', width: 32, value: (m) => m.specialty || null },
      {
        label: 'شعبه',
        width: 28,
        value: (m) =>
          m.branchIds.length === 1
            ? (byId.get(m.branchIds[0])?.name ?? null)
            : m.branchIds.length.toLocaleString('fa-IR') + ' شعبه',
      },
      { label: 'نقش', width: 20, value: (m) => staffRoleLabels[m.role] },
      {
        label: 'وضعیت فعالیت',
        width: 20,
        value: (m) => {
          if (m.active) return 'فعال'
          if (!m.enabled) return 'غیرفعال'
          if (salon.suspended) return 'تعلیق سالن'
          if (roster.providerLimit === 0) return 'بدون اشتراک فعال'
          return m.branchIds.some((id) => byId.get(id)?.active) ? 'خارج از ظرفیت' : 'بدون شعبهٔ فعال'
        },
        highlight: (m) =>
          m.active ? { color: colors.green, fill: colors.mint } : { color: colors.brand, fill: colors.light },
      },
      {
        label: 'دعوت به پنل',
        width: 20,
        value: (m) => (!m.invited ? 'بدون دعوت' : m.joined ? 'وارد شده' : 'دعوت شده'),
      },
      { label: 'شناسهٔ عضو', width: 47, value: (m) => m.id, format: '@' },
    ],
    members,
  )
  people.properties.defaultRowHeight = 42

  // One row per branch keeps every assignment filterable and shows the hours that actually overlap.
  const assignments = members.flatMap((member) =>
    member.branchIds.flatMap((id) => {
      const branch = byId.get(id)
      return branch ? [{ member, branch }] : []
    }),
  )
  const schedule = report.table<(typeof assignments)[number]>(
    'برنامهٔ هفتگی',
    'برنامهٔ هفتگی به تفکیک شعبه',
    [
      { label: 'نام و نام خانوادگی', width: 30, value: ({ member }) => member.name },
      { label: 'شماره موبایل', width: 20, value: ({ member }) => member.phone, format: '@' },
      { label: 'شعبه', width: 28, value: ({ branch }) => branch.name },
      {
        label: 'وضعیت',
        width: 20,
        value: ({ member, branch }) =>
          !branch.active ? 'شعبه غیرفعال' : member.active ? 'فعال' : 'همکار غیرفعال',
      },
      { label: 'برنامه', width: 20, value: ({ member }) => (member.hours ? 'شخصی' : 'طبق برنامهٔ شعبه') },
      ...weekdays.map((label, index) => ({
        label,
        width: 21,
        value: ({ member, branch }: (typeof assignments)[number]) =>
          shifts(intersectHours(member.hours?.[index] ?? null, branch.hours?.[index] ?? null)),
      })),
    ],
    assignments,
  )
  schedule.properties.defaultRowHeight = 62

  const exceptions = members.flatMap((member) => member.exceptions.map((range) => ({ member, range })))
  const special = report.table<(typeof exceptions)[number]>(
    'مرخصی و ساعت ویژه',
    'مرخصی و ساعت ویژهٔ کارکنان',
    [
      { label: 'نام و نام خانوادگی', width: 30, value: ({ member }) => member.name },
      { label: 'شماره موبایل', width: 20, value: ({ member }) => member.phone, format: '@' },
      { label: 'از تاریخ', width: 20, value: ({ range }) => persianDate.format(new Date(range.start)) },
      { label: 'تا تاریخ', width: 20, value: ({ range }) => persianDate.format(new Date(range.end)) },
      { label: 'نوع', width: 20, value: ({ range }) => (range.shifts.length ? 'ساعت ویژه' : 'مرخصی') },
      {
        label: 'ساعت کاری',
        width: 24,
        value: ({ range }) => (range.shifts.length ? shifts(range.shifts) : null),
      },
      { label: 'عنوان', width: 40, value: ({ range }) => range.title || null },
    ],
    exceptions,
  )
  special.properties.defaultRowHeight = 44
  return report.file('staff')
}

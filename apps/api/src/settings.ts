import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common'
import type { Request } from 'express'
import {
  branchCapacity,
  instagramPattern,
  isBranchHours,
  type Branch,
  type Salon,
  type SalonSettings,
} from '../../../packages/contracts/index.js'
import { Access, salonColumns } from './access.js'
import { Database, type Query } from './database.js'
import { thumbnail } from './thumbnail.js'
import { digits, field, flag, id, phone, unique, type Fields } from './validation.js'

type SettingsRow = Salon & Pick<SalonSettings, 'description' | 'instagram' | 'logo'> & { at: Date }
type Snapshot = { settings: SalonSettings; full: boolean }
type Mutation = (query: Query, snapshot: Snapshot) => Promise<void>

const duplicate = 'این نام برای شعبهٔ دیگری ثبت شده است.'
const protectedBranch = () => new ConflictException('ابتدا شعبهٔ دیگری را به‌عنوان شعبهٔ اصلی انتخاب کنید.')

function validateKeys(data: Fields, allowed: string[]) {
  const keys = Object.keys(data)
  if (!keys.length || keys.some((key) => !allowed.includes(key))) {
    throw new BadRequestException('اطلاعات ارسالی را بررسی کنید.')
  }
}

function text(value: unknown, label: string, max: number) {
  if (typeof value !== 'string') throw new BadRequestException(label + ' را بررسی کنید.')
  return field(value, label, max, 0)
}

function branchValues(data: Fields, current?: Branch) {
  validateKeys(data, ['name', 'phone', 'city', 'address', 'hours'])
  const hours = 'hours' in data ? data.hours : (current?.hours ?? null)
  if (hours !== null && !isBranchHours(hours)) {
    throw new BadRequestException('ساعت‌های کاری شعبه را بررسی کنید.')
  }
  return [
    field('name' in data ? data.name : current?.name, 'نام شعبه', 100, 2),
    'phone' in data ? phone(text(data.phone, 'شماره تماس', 30), false) : (current?.phone ?? ''),
    'city' in data ? text(data.city, 'شهر', 80) : (current?.city ?? ''),
    'address' in data ? text(data.address, 'نشانی', 500) : (current?.address ?? ''),
    hours === null ? null : JSON.stringify(hours),
  ]
}

// Never erase or disable a saved branch when a subscription expires or changes.
// The primary branch gets the first slot, then the oldest enabled branches.
async function snapshot(q: Query, salonId: string): Promise<Snapshot> {
  const [record] = await q<SettingsRow>(
    `SELECT ${salonColumns}, description, instagram, logo, statement_timestamp() AS at
     FROM salons WHERE id=$1`,
    [salonId],
  )
  const { at, description, instagram, logo, ...salon } = record
  const capacity = branchCapacity(salon, at.getTime())
  const rows = await q<Omit<Branch, 'active'>>(
    `SELECT id, name, phone, city, address, hours, is_primary AS "primary", enabled
     FROM branches WHERE salon_id=$1 ORDER BY is_primary DESC, created_at, id`,
    [salonId],
  )
  const limit = capacity ?? Infinity
  let enabled = 0
  const branches = rows.map((row) => {
    if (row.enabled) enabled++
    return { ...row, active: row.enabled && enabled <= limit }
  })
  return { settings: { salon, description, instagram, logo, branches }, full: enabled >= limit }
}

function requireCapacity({ full }: Snapshot) {
  if (full)
    throw new ForbiddenException('ظرفیت شعبه‌های فعال تکمیل است. برای افزایش ظرفیت، اشتراک را بررسی کنید.')
}

function findBranch(settings: SalonSettings, branchId: string) {
  const key = id(branchId)
  const branch = settings.branches.find((item) => item.id === key)
  if (!branch) throw new NotFoundException('شعبه پیدا نشد.')
  return branch
}

@Controller('salons/:id')
export class SalonSettingsController {
  constructor(
    @Inject(Database) private db: Database,
    @Inject(Access) private access: Access,
  ) {}

  private async withSalon(req: Request, salonId: string, mutate?: Mutation) {
    const { user } = await this.access.own(req, salonId)
    return this.db.transaction(
      async (q) => {
        // Serialize slot allocation, primary changes and billing on the salon row.
        // Read the effective plan only after the lock has been acquired.
        const [row] = await q(
          'SELECT id FROM salons WHERE id=$1 AND owner_id=$2 FOR ' + (mutate ? 'UPDATE' : 'SHARE'),
          [salonId, user.id],
        )
        if (!row) throw new NotFoundException('سالن پیدا نشد.')
        const before = await snapshot(q, salonId)
        if (!mutate) return before.settings
        if (before.settings.salon.suspended)
          throw new ForbiddenException('برای فعال‌سازی سالن با تیم میرای تماس بگیرید.')
        await mutate(q, before)
        return (await snapshot(q, salonId)).settings
      },
      { ownerId: user.id, salonId },
    )
  }

  @Get('settings')
  settings(@Req() req: Request, @Param('id') salonId: string) {
    return this.withSalon(req, salonId)
  }

  @Patch('settings')
  update(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    return this.withSalon(req, salonId, async (q, { settings }) => {
      validateKeys(data, ['name', 'description', 'instagram', 'logo'])
      const name = 'name' in data ? field(data.name, 'نام سالن', 100, 2) : settings.salon.name
      const description =
        'description' in data ? text(data.description, 'معرفی سالن', 600) : settings.description
      const instagram =
        'instagram' in data ? digits(text(data.instagram, 'شناسه اینستاگرام', 30)) : settings.instagram
      if (instagram && !instagramPattern.test(instagram)) {
        throw new BadRequestException('شناسه اینستاگرام را بدون @ وارد کنید.')
      }
      const logo = 'logo' in data ? await thumbnail(data.logo, 'لوگوی سالن') : settings.logo
      await q('UPDATE salons SET name=$2,description=$3,instagram=$4,logo=$5 WHERE id=$1', [
        salonId,
        name,
        description,
        instagram,
        logo,
      ])
    })
  }

  @Post('branches')
  add(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    return this.withSalon(req, salonId, async (q, state) => {
      const values = branchValues(data)
      requireCapacity(state)
      await unique(
        q('INSERT INTO branches(salon_id,name,phone,city,address,hours) VALUES ($1,$2,$3,$4,$5,$6)', [
          salonId,
          ...values,
        ]),
        duplicate,
      )
    })
  }

  @Patch('branches/:branchId')
  edit(
    @Req() req: Request,
    @Param('id') salonId: string,
    @Param('branchId') branchId: string,
    @Body() data: Fields,
  ) {
    return this.withSalon(req, salonId, async (q, state) => {
      const branch = findBranch(state.settings, branchId)
      if ('enabled' in data) {
        validateKeys(data, ['enabled'])
        const enabled = flag(data.enabled)
        if (branch.primary && !enabled) throw protectedBranch()
        if (enabled && !branch.active) requireCapacity(state)
        await q('UPDATE branches SET enabled=$3 WHERE salon_id=$1 AND id=$2', [salonId, branchId, enabled])
        return
      }
      if ('primary' in data) {
        validateKeys(data, ['primary'])
        if (!flag(data.primary)) throw new BadRequestException('شعبهٔ اصلی را انتخاب کنید.')
        if (!branch.active) throw new ConflictException('فقط یک شعبهٔ فعال می‌تواند شعبهٔ اصلی باشد.')
        if (branch.primary) return
        await q('UPDATE branches SET is_primary=false WHERE salon_id=$1 AND is_primary', [salonId])
        await q('UPDATE branches SET is_primary=true WHERE salon_id=$1 AND id=$2', [salonId, branchId])
      } else {
        const values = branchValues(data, branch)
        await unique(
          q('UPDATE branches SET name=$3,phone=$4,city=$5,address=$6,hours=$7 WHERE salon_id=$1 AND id=$2', [
            salonId,
            branchId,
            ...values,
          ]),
          duplicate,
        )
        if (!branch.primary) return
      }
      // Keep the existing dashboard and platform contact fields in sync.
      await q(
        `UPDATE salons s SET phone=b.phone,city=b.city,address=b.address FROM branches b
         WHERE s.id=$1 AND b.salon_id=s.id AND b.is_primary`,
        [salonId],
      )
    })
  }

  @Delete('branches/:branchId')
  remove(@Req() req: Request, @Param('id') salonId: string, @Param('branchId') branchId: string) {
    return this.withSalon(req, salonId, async (q, { settings }) => {
      if (findBranch(settings, branchId).primary) throw protectedBranch()
      await q('DELETE FROM branches WHERE salon_id=$1 AND id=$2 AND NOT is_primary', [salonId, branchId])
    })
  }
}

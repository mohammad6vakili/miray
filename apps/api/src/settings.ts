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
import { isDeepStrictEqual } from 'node:util'
import {
  avatarMaxLength,
  branchCapacity,
  galleryLimit,
  instagramPattern,
  isBranchExceptions,
  isBranchHours,
  isBranchLocation,
  isSalonPreferences,
  telegramPattern,
  type Branch,
  type Salon,
  type SalonSettings,
} from '../../../packages/contracts/index.js'
import { Access, salonColumns } from './access.js'
import { Database, type Query } from './database.js'
import { loadBranches } from './salon-state.js'
import { thumbnail } from './thumbnail.js'
import { branchAddress, digits, field, flag, id, phone, unique, type Fields } from './validation.js'

type SettingsRow = Salon & Omit<SalonSettings, 'salon' | 'branches'> & { at: Date }
type Snapshot = { settings: SalonSettings; capacity: number | null }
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

function telegramHandle(value: unknown) {
  const input = digits(text(value, 'شناسهٔ تلگرام', 256))
  if (!input) return ''
  const link = /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([^/?]+)\/?(?:\?.*)?$/i.exec(input)
  const handle = link?.[1] ?? input.replace(/^@/, '')
  if (!telegramPattern.test(handle)) throw new BadRequestException('نام کاربری تلگرام را بررسی کنید.')
  return handle
}

function bookingPreferences(data: Fields, current: SalonSettings['preferences']) {
  if (!('preferences' in data)) return current
  if (!isSalonPreferences(data.preferences) || !isSalonPreferences(data.previousPreferences)) {
    throw new BadRequestException('تنظیمات نوبت‌دهی را بررسی کنید.')
  }
  if (!isDeepStrictEqual(data.previousPreferences, current)) {
    throw new ConflictException('تنظیمات نوبت‌دهی تغییر کرده است. اطلاعات تازه را بررسی کنید.')
  }
  return data.preferences
}

function branchValues(data: Fields, current?: Branch) {
  const allowed = ['name', 'phone', 'province', 'city', 'address', 'hours', 'location', 'exceptions']
  if (current && 'exceptions' in data) allowed.push('exceptionsVersion')
  validateKeys(data, allowed)
  const hours = 'hours' in data ? data.hours : (current?.hours ?? null)
  if (hours !== null && !isBranchHours(hours)) {
    throw new BadRequestException('ساعت‌های کاری شعبه را بررسی کنید.')
  }
  const location = 'location' in data ? data.location : (current?.location ?? null)
  if (location !== null && !isBranchLocation(location)) {
    throw new BadRequestException('موقعیت شعبه روی نقشه را بررسی کنید.')
  }
  const exceptions = 'exceptions' in data ? data.exceptions : (current?.exceptions ?? [])
  if (!isBranchExceptions(exceptions)) {
    throw new BadRequestException(
      'تاریخ‌ها و ساعت‌های ویژهٔ شعبه را بررسی کنید. بازه‌ها نباید هم‌پوشانی داشته باشند.',
    )
  }
  // The salon lock makes this comparison and the subsequent version increment atomic.
  if (current && 'exceptions' in data) {
    const version = data.exceptionsVersion
    if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) {
      throw new BadRequestException('نسخهٔ برنامهٔ روزهای ویژه معتبر نیست.')
    }
    if (version !== current.exceptionsVersion) {
      throw new ConflictException('برنامهٔ روزهای ویژه تغییر کرده است. اطلاعات تازه را بررسی کنید.')
    }
  }
  const { province, city, address } = branchAddress(data, current)
  return [
    field('name' in data ? data.name : current?.name, 'نام شعبه', 100, 2),
    'phone' in data ? phone(text(data.phone, 'شماره تماس', 30), false) : (current?.phone ?? ''),
    province,
    city,
    address,
    hours === null ? null : JSON.stringify(hours),
    location === null ? null : JSON.stringify(location),
    JSON.stringify(exceptions),
  ]
}

// Never erase or disable a saved branch when a subscription expires or changes.
// The primary branch gets the first slot, then the oldest enabled branches.
async function snapshot(q: Query, salonId: string): Promise<Snapshot> {
  const [record] = await q<SettingsRow>(
    `SELECT ${salonColumns}, description, instagram, telegram, whatsapp, preferences, gallery, logo,
            statement_timestamp() AS at
     FROM salons WHERE id=$1`,
    [salonId],
  )
  const { at, description, instagram, telegram, whatsapp, preferences, gallery, logo, ...salon } = record
  const capacity = branchCapacity(salon, at.getTime())
  const branches = await loadBranches(q, salon, at)
  return {
    settings: { salon, description, instagram, telegram, whatsapp, preferences, gallery, logo, branches },
    capacity,
  }
}

function requireCapacity({ settings: { branches }, capacity }: Snapshot, action: 'create' | 'enable') {
  if (capacity === null) return
  // Inactive branches still count towards registration. After a downgrade,
  // owners may choose which of their existing branches use the active slots.
  if (action === 'create' && branches.length >= capacity)
    throw new ForbiddenException(
      'سقف ثبت شعبه در اشتراک شما تکمیل است. شعبه‌های غیرفعال هم در این تعداد حساب می‌شوند.',
    )
  if (action === 'enable' && branches.filter((branch) => branch.enabled).length >= capacity)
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
      const allowed = ['name', 'description', 'instagram', 'telegram', 'whatsapp', 'preferences', 'logo']
      if ('preferences' in data) allowed.push('previousPreferences')
      validateKeys(data, allowed)
      const name = 'name' in data ? field(data.name, 'نام سالن', 100, 2) : settings.salon.name
      const description =
        'description' in data ? text(data.description, 'معرفی سالن', 600) : settings.description
      const instagram =
        'instagram' in data ? digits(text(data.instagram, 'شناسه اینستاگرام', 30)) : settings.instagram
      if (instagram && !instagramPattern.test(instagram)) {
        throw new BadRequestException('شناسه اینستاگرام را بدون @ وارد کنید.')
      }
      const telegram = 'telegram' in data ? telegramHandle(data.telegram) : settings.telegram
      const whatsapp = 'whatsapp' in data ? text(data.whatsapp, 'شماره واتساپ', 30) : settings.whatsapp
      const preferences = bookingPreferences(data, settings.preferences)
      const logo = 'logo' in data ? await thumbnail(data.logo, 'لوگوی سالن') : settings.logo
      await q(
        `UPDATE salons SET name=$2,description=$3,instagram=$4,logo=$5,telegram=$6,whatsapp=$7,preferences=$8
         WHERE id=$1`,
        [
          salonId,
          name,
          description,
          instagram,
          logo,
          telegram,
          whatsapp ? phone(whatsapp) : '',
          JSON.stringify(preferences),
        ],
      )
    })
  }

  @Post('settings/photos')
  addPhoto(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    return this.withSalon(req, salonId, async (q, { settings: { gallery } }) => {
      validateKeys(data, ['image'])
      const photo = await thumbnail(data.image, 'عکس سالن')
      if (!photo) throw new BadRequestException('عکس سالن را انتخاب کنید.')
      if (gallery.includes(photo)) throw new ConflictException('این عکس قبلاً به گالری اضافه شده است.')
      if (gallery.length >= galleryLimit) {
        throw new ConflictException('ظرفیت گالری تکمیل است. برای افزودن عکس جدید، ابتدا یک عکس را حذف کنید.')
      }
      await q('UPDATE salons SET gallery=$2 WHERE id=$1', [salonId, JSON.stringify([...gallery, photo])])
    })
  }

  @Delete('settings/photos')
  removePhoto(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    return this.withSalon(req, salonId, async (q, { settings: { gallery } }) => {
      validateKeys(data, ['image'])
      const photo = field(data.image, 'عکس سالن', avatarMaxLength)
      if (!/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(photo)) {
        throw new BadRequestException('عکس سالن را بررسی کنید.')
      }
      // Identify the confirmed photo by its exact contents, never by a stale gallery position.
      if (!gallery.includes(photo)) throw new ConflictException('این عکس دیگر در گالری نیست.')
      const next = gallery.filter((item) => item !== photo)
      await q('UPDATE salons SET gallery=$2 WHERE id=$1', [salonId, JSON.stringify(next)])
    })
  }

  @Post('branches')
  add(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    return this.withSalon(req, salonId, async (q, state) => {
      const values = branchValues(data)
      requireCapacity(state, 'create')
      await unique(
        q(
          `INSERT INTO branches(salon_id,name,phone,province,city,address,hours,location,exceptions)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [salonId, ...values],
        ),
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
        if (enabled && !branch.active) requireCapacity(state, 'enable')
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
          q(
            `UPDATE branches SET name=$3,phone=$4,province=$5,city=$6,address=$7,hours=$8,location=$9,
              exceptions=$10,exceptions_version=exceptions_version+$11
             WHERE salon_id=$1 AND id=$2`,
            [salonId, branchId, ...values, 'exceptions' in data ? 1 : 0],
          ),
          duplicate,
        )
        if (!branch.primary) return
      }
      // Keep the existing dashboard and platform contact fields in sync.
      await q(
        `UPDATE salons s SET phone=b.phone,province=b.province,city=b.city,address=b.address FROM branches b
         WHERE s.id=$1 AND b.salon_id=s.id AND b.is_primary`,
        [salonId],
      )
    })
  }

  @Delete('branches/:branchId')
  remove(@Req() req: Request, @Param('id') salonId: string, @Param('branchId') branchId: string) {
    return this.withSalon(req, salonId, async (q, { settings }) => {
      if (findBranch(settings, branchId).primary) throw protectedBranch()
      const [assigned] = await q('SELECT 1 FROM staff_branches WHERE salon_id=$1 AND branch_id=$2 LIMIT 1', [
        salonId,
        branchId,
      ])
      if (assigned) throw new ConflictException('ابتدا کارکنان این شعبه را به شعبهٔ دیگری منتقل کنید.')
      await q('DELETE FROM branches WHERE salon_id=$1 AND id=$2 AND NOT is_primary', [salonId, branchId])
    })
  }
}

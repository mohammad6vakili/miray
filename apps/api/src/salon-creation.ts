import { BadRequestException, ConflictException } from '@nestjs/common'
import type { Salon, SlugAvailability } from '../../../packages/contracts/index.js'
import { salonColumns } from './access.js'
import type { Database, Query } from './database.js'
import { branchAddress, field, fullName, parseSalonSlug, phone, unique, type Fields } from './validation.js'

type Creator = 'owner' | 'admin'

export function alreadyOwned(creator: Creator = 'owner') {
  return new ConflictException({
    code: 'SALON_ALREADY_OWNED',
    message:
      creator === 'admin'
        ? 'صاحب این شماره قبلاً یک سالن ثبت کرده است.'
        : 'با این شماره قبلاً یک سالن ثبت شده است. برای افزودن شعبه به «سالن و شعبه‌ها» بروید.',
  })
}

export async function salonAvailability(db: Database, candidate: string): Promise<SlugAvailability> {
  const { slug, reserved } = parseSalonSlug(candidate)
  if (reserved) return { status: 'reserved' }
  const [match] = await db.scoped({ slug })('SELECT 1 FROM salons WHERE slug=$1', [slug])
  return { status: match ? 'taken' : 'available' }
}

function slugConflict(creator: Creator, message: string) {
  return creator === 'admin' ? { code: 'SALON_SLUG_TAKEN', message } : message
}

export function salonDraft(data: Fields, creator: Creator) {
  const { slug, reserved } = parseSalonSlug(data.slug)
  if (reserved)
    throw new ConflictException(slugConflict(creator, 'این آدرس رزرو شده است. آدرس دیگری انتخاب کنید.'))
  const contactPhone = phone(data.phone, false)
  if (!contactPhone) throw new BadRequestException('شماره تماس سالن را وارد کنید.')
  return {
    creator,
    slug,
    ownerName: fullName(data.ownerName),
    ...branchAddress(data, undefined, { required: true }),
    name: field(data.name, 'نام سالن', 100, 2),
    phone: contactPhone,
  }
}

export async function insertSalon(q: Query, ownerId: string, draft: ReturnType<typeof salonDraft>) {
  const { name, slug, province, city, address, phone, creator } = draft
  const [salon] = await unique(
    q<Salon>(
      `INSERT INTO salons(owner_id,name,slug,province,city,address,phone) VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (owner_id) DO NOTHING RETURNING ${salonColumns}`,
      [ownerId, name, slug, province, city, address, phone],
    ),
    slugConflict(creator, 'این آدرس قبلاً انتخاب شده است. آدرس دیگری وارد کنید.'),
  )
  if (!salon) throw alreadyOwned(creator)
  return salon
}

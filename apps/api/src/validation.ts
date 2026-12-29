import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import {
  branchAddressErrors,
  fullNameError,
  normalizeFullName,
  salonSlugPattern,
  type BranchAddress,
} from '../../../packages/contracts/index.js'

export type Fields = Record<string, unknown>

export function digits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (c) => String(c.charCodeAt(0) & 15))
}

export function field(value: unknown, label: string, max: number, min = 1): string {
  if (value == null && min === 0) return ''
  if (typeof value !== 'string') throw new BadRequestException(label + ' را بررسی کنید.')
  const text = value.trim()
  if (text.length > max || Array.from(text).length < min || text.includes('\0')) {
    throw new BadRequestException(label + ' را بررسی کنید.')
  }
  return text
}

export function branchAddress(
  data: Fields,
  current?: BranchAddress,
  { required = false } = {},
): BranchAddress {
  // Allow unrelated edits to older records that predate the province field.
  if (!required && current && !('province' in data || 'city' in data || 'address' in data)) return current
  function part(key: keyof BranchAddress, label: string, max: number) {
    if (!(key in data)) return current?.[key] ?? ''
    if (typeof data[key] !== 'string') throw new BadRequestException(label + ' را بررسی کنید.')
    return field(data[key], label, max, 0)
  }
  const value = {
    province: part('province', 'استان', 80),
    city: part('city', 'شهر', 80),
    address: part('address', 'نشانی', 500),
  }
  const error = Object.values(branchAddressErrors(value, required)).find(Boolean)
  if (error) throw new BadRequestException(error)
  return value
}

export function fullName(value: unknown) {
  const input = typeof value === 'string' ? value : ''
  const message = fullNameError(input)
  if (message) throw new BadRequestException({ message, code: 'INVALID_FULL_NAME' })
  return normalizeFullName(input)
}

export function phone(value: unknown, mobile = true) {
  const input = field(value, 'شماره تماس', 30, mobile ? 1 : 0)
  const cleaned = digits(input)
    .replace(/[\s()-]/g, '')
    .replace(/^(?:\+98|0098)/, '0')
  if (mobile ? !/^09\d{9}$/.test(cleaned) : input && !/^0\d{10}$/.test(cleaned)) {
    throw new BadRequestException(
      mobile ? 'شماره موبایل را درست وارد کنید.' : 'شماره تماس را با پیش‌شماره وارد کنید.',
    )
  }
  return cleaned
}

export function flag(value: unknown) {
  if (typeof value !== 'boolean') throw new BadRequestException('وضعیت را بررسی کنید.')
  return value
}

export function id(value: string) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value))
    throw new NotFoundException('موردی پیدا نشد.')
  return value
}

const reserved = new Set([
  'admin',
  'api',
  'www',
  'app',
  'account',
  'auth',
  'help',
  'docs',
  'blog',
  'cdn',
  'static',
  'assets',
  'support',
  'dashboard',
  'mail',
  'ns1',
  'ns2',
  'miray',
  'billing',
  'staging',
  'localhost',
  'super-admin',
  'login',
])

export function parseSalonSlug(value: unknown) {
  const text = digits(field(value, 'آدرس سالن', 40)).toLowerCase()
  if (!salonSlugPattern.test(text)) {
    throw new BadRequestException(
      'آدرس را با ۳ تا ۴۰ حرف انگلیسی، عدد یا خط تیره بنویسید. ابتدا و انتهای آن خط تیره نگذارید.',
    )
  }
  return { slug: text, reserved: reserved.has(text) }
}

export const platformDomains = [
  'localhost',
  'getmiray.ir',
  process.env.MIRAY_ROOT_DOMAIN?.toLowerCase(),
].filter((item): item is string => !!item)

export function domain(value: unknown) {
  const host = digits(field(value, 'دامنه', 270))
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '')
  const labels = host.split('.')
  if (
    host.length > 253 ||
    labels.length < 2 ||
    !/^[a-z]{2,63}$/.test(labels.at(-1)!) ||
    labels.some((label) => !/^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/.test(label)) ||
    platformDomains.some((root) => host === root || host.endsWith('.' + root))
  ) {
    throw new BadRequestException('دامنه را مانند example.com وارد کنید.')
  }
  return host
}

export async function unique<T>(
  operation: Promise<T>,
  message: string | { code: string; message: string },
): Promise<T> {
  try {
    return await operation
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw new ConflictException(message)
    throw error
  }
}

import { BadRequestException } from '@nestjs/common'
import sharp from 'sharp'
import { avatarMaxLength, avatarSize } from '../../../packages/contracts/index.js'

export async function thumbnail(value: unknown, label: string) {
  if (value === null) return null
  const invalid = new BadRequestException(label + ' معتبر نیست. عکس دیگری انتخاب کنید.')
  const prefix = 'data:image/jpeg;base64,'
  if (typeof value !== 'string' || value.length > avatarMaxLength || !value.startsWith(prefix)) throw invalid
  const encoded = value.slice(prefix.length)
  const bytes = Buffer.from(encoded, 'base64')
  if (bytes.toString('base64') !== encoded || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw invalid

  // Only retain the decoded pixels. Discard metadata and anything appended to the JPEG.
  try {
    const image = sharp(bytes, { limitInputPixels: avatarSize ** 2 })
    const { format, width, height } = await image.metadata()
    if (format !== 'jpeg' || width !== avatarSize || height !== avatarSize) throw invalid
    const webp = await image.webp({ quality: 80 }).toBuffer()
    const avatar = 'data:image/webp;base64,' + webp.toString('base64')
    if (avatar.length > avatarMaxLength) throw invalid
    return avatar
  } catch {
    throw invalid
  }
}

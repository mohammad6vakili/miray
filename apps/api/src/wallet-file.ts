import { BadRequestException } from '@nestjs/common'
import sharp from 'sharp'
import { walletFileBytes, type WalletAttachment } from '../../../packages/contracts/index.js'
import { field } from './validation.js'

export async function walletFile(input: unknown): Promise<WalletAttachment> {
  const invalid = new BadRequestException('یک تصویر یا فایل PDF معتبر با حجم حداکثر ۲ مگابایت انتخاب کنید.')
  if (!input || typeof input !== 'object') throw invalid
  const { name, data } = input as WalletAttachment
  const safeName = field(name, 'نام فایل', 180).replace(/[\\/\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, '_')
  if (typeof data !== 'string' || data.length > 4 * Math.ceil(walletFileBytes / 3) + 40) throw invalid
  const match = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,/.exec(data)
  if (!match) throw invalid
  const encoded = data.slice(match[0].length)
  const bytes = Buffer.from(encoded, 'base64')
  if (!bytes.length || bytes.length > walletFileBytes || bytes.toString('base64') !== encoded) throw invalid
  if (match[1] === 'application/pdf') {
    if (
      !/\.pdf$/i.test(safeName) ||
      !/^%PDF-\d\.\d/.test(bytes.subarray(0, 9).toString('latin1')) ||
      !/%%EOF\s*$/.test(bytes.subarray(-1024).toString('latin1'))
    )
      throw invalid
    // PDF documents are delivered only as authenticated downloads.
    return { name: safeName, data }
  }
  try {
    const image = sharp(bytes, { limitInputPixels: 24_000_000, failOn: 'error' })
    const { format, width, height } = await image.metadata()
    if (!width || !height || 'image/' + format !== match[1]) throw invalid
    // Decode the whole document, retaining its aspect ratio and readable detail.
    const clean = await image
      .rotate()
      .resize({ width: 3000, height: 3000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 90 })
      .toBuffer()
    return {
      name: safeName.replace(/\.[^.]*$/, '') + '.webp',
      data: 'data:image/webp;base64,' + clean.toString('base64'),
    }
  } catch {
    throw invalid
  }
}

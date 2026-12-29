import { avatarMaxLength, avatarSize } from './api'
import { dimensions, type Crop, type Source } from './photoCrop'

const types = ['image/jpeg', 'image/png', 'image/webp']
export const photoAccept = types.join(',')

export function photoError(file: File) {
  if (!types.includes(file.type)) return 'یک عکس با فرمت JPG، PNG یا WebP انتخاب کنید.'
  if (file.size > 8 * 1024 * 1024) return 'حجم عکس باید حداکثر ۸ مگابایت باشد.'
  return ''
}

export type Photo = Source & { image: HTMLImageElement }

// Sample the original once at confirmation time, independently of screen size.
// The rounded mask belongs to the UI. Store a square, just like the server expects.
export function thumbnail(source: Photo, crop: Crop) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = avatarSize
  const context = canvas.getContext('2d')
  if (!context) return
  context.fillStyle = '#fff'
  context.fillRect(0, 0, avatarSize, avatarSize)
  context.imageSmoothingQuality = 'high'
  const { width, height } = dimensions(source, crop)
  context.translate((0.5 + crop.x) * avatarSize, (0.5 + crop.y) * avatarSize)
  context.scale(crop.mirrored ? -avatarSize : avatarSize, avatarSize)
  context.rotate((crop.turns * Math.PI) / 2)
  context.drawImage(source.image, -width / 2, -height / 2, width, height)
  for (const quality of [0.9, 0.75, 0.55, 0.35]) {
    const result = canvas.toDataURL('image/jpeg', quality)
    if (result.startsWith('data:image/jpeg;base64,') && result.length <= avatarMaxLength) return result
  }
}

import { avatarMaxLength, avatarSize } from './api'

const types = ['image/jpeg', 'image/png', 'image/webp']
export const photoAccept = types.join(',')

export function photoError(file: File) {
  if (!types.includes(file.type)) return 'یک عکس با فرمت JPG، PNG یا WebP انتخاب کنید.'
  if (file.size > 8 * 1024 * 1024) return 'حجم عکس باید حداکثر ۸ مگابایت باشد.'
  return ''
}

// Crop portraits, but keep the full artwork for salon logos.
export async function thumbnail(file: File, fit: 'cover' | 'contain' = 'cover') {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { naturalWidth: w, naturalHeight: h } = image
    const scale = avatarSize / (fit === 'cover' ? Math.min(w, h) : Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = avatarSize
    const context = canvas.getContext('2d')
    if (!context) return
    context.fillStyle = '#fff'
    context.fillRect(0, 0, avatarSize, avatarSize)
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, (avatarSize - w * scale) / 2, (avatarSize - h * scale) / 2, w * scale, h * scale)
    for (const quality of [0.9, 0.75, 0.55, 0.35]) {
      const result = canvas.toDataURL('image/jpeg', quality)
      if (result.length <= avatarMaxLength) return result
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

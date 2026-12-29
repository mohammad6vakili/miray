// All positions and lengths are in crop-frame widths, with the origin at its
// centre. This keeps the large frame, small preview and exported pixels aligned.
export type Point = { x: number; y: number }
export type Crop = Point & { zoom: number; turns: number; mirrored: boolean; fit: boolean }
export type Source = { width: number; height: number; radius: number }
export const maxZoom = 5
const centre = { x: 0, y: 0 }

export function initialCrop(fit = false): Crop {
  return { ...centre, zoom: 1, turns: 0, mirrored: false, fit }
}

export function dimensions({ width, height, radius }: Source, crop: Crop) {
  // Inscribe the whole artwork inside the rounded corners in fit mode.
  const safeSide = 1 - 2 * radius * (1 - Math.SQRT1_2)
  const fit = radius === 0.5 ? 1 / Math.hypot(width, height) : safeSide / Math.max(width, height)
  const scale = crop.zoom * (crop.fit ? fit : 1 / Math.min(width, height))
  return { width: width * scale, height: height * scale }
}

function limit(offset: number, length: number) {
  const edge = Math.abs(length - 1) / 2
  return Math.max(-edge, Math.min(offset, edge))
}

// Move the point under the finger (or midpoint of a pinch) from 'from' to 'to'.
// A shorter side can move inside the frame in fit mode. A longer side must cover it.
export function transformCrop(source: Source, crop: Crop, zoom: number, from = centre, to = from): Crop {
  const next = { ...crop, zoom: Math.max(1, Math.min(zoom, maxZoom)) }
  const { width, height } = dimensions(source, next)
  const factor = next.zoom / crop.zoom
  const rotated = next.turns % 2 !== 0
  next.x = limit(to.x + (crop.x - from.x) * factor, rotated ? height : width)
  next.y = limit(to.y + (crop.y - from.y) * factor, rotated ? width : height)
  return next
}

export function rotateCrop(crop: Crop): Crop {
  // Reflection is horizontal in screen space, so its rotation order reverses.
  return { ...crop, x: -crop.y, y: crop.x, turns: (crop.turns + (crop.mirrored ? 3 : 1)) % 4 }
}

export function flipCrop(crop: Crop): Crop {
  return { ...crop, mirrored: !crop.mirrored, x: -crop.x }
}

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { require as loadTS } from 'tsx/cjs/api'

const { initialCrop, dimensions, transformCrop, flipCrop, rotateCrop, maxZoom } = loadTS(
  '../lib/photoCrop.ts',
  import.meta.url,
)

const landscape = { width: 1200, height: 600, radius: 0.5 }
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' ≠ ' + expected)

test('cover fills the crop and fit keeps all four corners inside the actual mask', () => {
  for (const radius of [0.5, 23 / 76, 10 / 192]) {
    for (const [width, height] of [
      [720, 720],
      [600, 900],
      [1800, 480],
    ]) {
      const source = { width, height, radius }
      const filled = dimensions(source, initialCrop())
      near(Math.min(filled.width, filled.height), 1)
      const fit = dimensions(source, initialCrop(true))
      near(fit.width / fit.height, width / height)
      const dx = Math.max(0, fit.width / 2 - (0.5 - radius))
      const dy = Math.max(0, fit.height / 2 - (0.5 - radius))
      assert(Math.hypot(dx, dy) <= radius + 1e-8)
    }
  }
})

test('pan never uncovers a photo edge, including after rotation and at both zoom limits', () => {
  const far = { x: 10, y: -10 }
  const zoomed = transformCrop(landscape, initialCrop(), 100, undefined, far)
  assert.equal(zoomed.zoom, maxZoom)
  near(zoomed.x, maxZoom - 0.5)
  near(zoomed.y, -(maxZoom - 1) / 2)
  const upright = transformCrop(landscape, rotateCrop(zoomed), 0.1, undefined, far)
  near(upright.zoom, 1)
  near(upright.x, 0)
  near(upright.y, -0.5)
})

test('pinch and wheel keep the selected pixel beneath the gesture as its centre moves', () => {
  const start = { x: 0.1, y: 0.2 }
  const end = { x: 0.2, y: -0.1 }
  const zoomed = transformCrop(landscape, initialCrop(), 2, start)
  near(zoomed.x, -0.1)
  near(zoomed.y, -0.2)
  const moved = transformCrop(landscape, zoomed, 3, start, end)
  for (const axis of ['x', 'y']) {
    near((end[axis] - moved[axis]) / moved.zoom, (start[axis] - zoomed[axis]) / zoomed.zoom)
  }
})

test('rotate and mirror preserve the selected region in screen space in either order', () => {
  const crop = { ...initialCrop(), x: 0.37, y: -0.2, zoom: 2 }
  const turned = rotateCrop(flipCrop(crop))
  near(turned.x, -crop.y)
  near(turned.y, -crop.x)
  assert.equal(turned.turns, 3)
  assert.deepEqual(flipCrop(flipCrop(crop)), crop)
  assert.deepEqual(rotateCrop(rotateCrop(rotateCrop(rotateCrop(crop)))), crop)
  assert.deepEqual(rotateCrop(flipCrop(rotateCrop(flipCrop(crop)))), crop)
})

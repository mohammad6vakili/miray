// Build a fresh Lottie composition for each player. Lottie annotates shapes in place.
const fixed = (k: number | number[]) => ({ a: 0, k })
const animated = (...frames: [number, ...number[]][]) => ({
  a: 1,
  k: frames.map(([t, ...s]) => ({ t, s, i: { x: [0.28], y: [1] }, o: { x: [0.35], y: [0] } })),
})

const circle = (radius: number) => ({ ty: 'el', p: fixed([0, 0]), s: fixed([radius * 2, radius * 2]), d: 1 })
const fill = (color: number[]) => ({ ty: 'fl', o: fixed(100), c: fixed(color), r: 1 })
function path(v: number[][], i = v.map(() => [0, 0]), o = v.map(() => [0, 0]), c = false) {
  return { ty: 'sh', ks: { a: 0, k: { v, i, o, c } } }
}

function layer(nm: string, shapes: object[], scale: object, position: object = fixed([105, 58, 0])) {
  return {
    nm,
    ty: 4,
    ip: 0,
    op: 96,
    st: 0,
    sr: 1,
    shapes,
    ks: { a: fixed([0, 0, 0]), o: fixed(100), p: position, r: fixed(0), s: scale },
  }
}

function badge(radius: number, color: number[], start: number) {
  return layer(
    'Badge',
    [circle(radius), fill(color)],
    animated(
      [start, 0, 0, 100],
      [start + 19, 110, 110, 100],
      [start + 31, 98, 98, 100],
      [start + 42, 100, 100, 100],
    ),
  )
}

function sparkle(x: number, y: number, start: number, color: number[], dot = false) {
  const star = path(
    [
      [0, -9],
      [7, 0],
      [0, 9],
      [-7, 0],
    ],
    [
      [-1, 7],
      [-5, -1],
      [1, -7],
      [5, 1],
    ],
    [
      [1, 7],
      [-5, 1],
      [-1, -7],
      [5, -1],
    ],
    true,
  )
  return layer(
    'Sparkle',
    [dot ? circle(2.5) : star, fill(color)],
    animated(
      [start, 0, 0, 100],
      [start + 12, 120, 120, 100],
      [start + 30, 75, 75, 100],
      [start + 45, 90, 90, 100],
    ),
    animated(
      [start, 105 + x * 0.55, 58 + y * 0.55, 0],
      [start + 18, 105 + x * 1.06, 58 + y * 1.06, 0],
      [start + 38, 105 + x, 58 + y, 0],
    ),
  )
}

export function successAnimation() {
  const mint = [0.27, 0.73, 0.58]
  const rose = [0.8, 0.19, 0.45]
  const gold = [0.97, 0.7, 0.24]
  return {
    v: '5.13.0',
    fr: 60,
    ip: 0,
    op: 96,
    w: 210,
    h: 116,
    assets: [],
    layers: [
      layer(
        'Check',
        [
          path([
            [-14, 0],
            [-4, 10],
            [15, -10],
          ]),
          { ty: 'st', c: fixed([1, 1, 1]), o: fixed(100), w: fixed(5), lc: 2, lj: 2 },
          { ty: 'tm', s: fixed(0), e: animated([16, 0], [44, 100]), o: fixed(0), m: 1 },
        ],
        fixed([100, 100, 100]),
      ),
      sparkle(61, -24, 15, rose),
      sparkle(-64, 14, 21, mint),
      sparkle(-57, -30, 27, gold, true),
      sparkle(63, 24, 32, gold),
      sparkle(84, -3, 34, mint, true),
      sparkle(-83, -8, 26, rose, true),
      badge(34, [0.045, 0.52, 0.382], 6),
      badge(43, [0.85, 0.97, 0.925], 3),
      badge(52, [0.945, 0.985, 0.968], 0),
    ].map((item, index) => ({ ...item, ind: index + 1 })),
  }
}

const [WIDTH, HEIGHT, DEPTH, PACKING, STRIPS, ROWS, TILE_WIDE, TILE_HIGH, TILES, FORMAT] = [256, 257, 258, 259, 273, 278, 322, 323, 324, 339]
const SIZES: Record<number, number> = { 3: 2, 4: 4 }

export interface Heights {
  wide: number
  high: number
  values: Float32Array
}

export function readHeights(bytes: ArrayBuffer): Heights {
  const view = new DataView(bytes)
  const small = view.getUint16(0) === 0x4949
  if (view.getUint16(2, small) !== 42) throw new Error('not a tiff')
  const start = view.getUint32(4, small)
  const tags = new Map<number, number[]>()
  for (let i = 0; i < view.getUint16(start, small); i++) {
    const at = start + 2 + i * 12
    const [tag, kind, count] = [view.getUint16(at, small), view.getUint16(at + 2, small), view.getUint32(at + 4, small)]
    const size = SIZES[kind]
    if (!size) continue
    const from = size * count > 4 ? view.getUint32(at + 8, small) : at + 8
    tags.set(tag, Array.from({ length: count }, (_, k) => (size === 2 ? view.getUint16(from + k * 2, small) : view.getUint32(from + k * 4, small))))
  }
  const one = (tag: number, otherwise: number) => tags.get(tag)?.[0] ?? otherwise
  const [wide, high] = [one(WIDTH, 0), one(HEIGHT, 0)]
  if (one(PACKING, 1) !== 1 || one(DEPTH, 0) !== 32 || one(FORMAT, 1) !== 3) throw new Error('unknown tiff')
  const tiled = tags.has(TILES)
  const [across, down] = tiled ? [one(TILE_WIDE, wide), one(TILE_HIGH, high)] : [wide, one(ROWS, high)]
  const values = new Float32Array(wide * high)
  tags.get(tiled ? TILES : STRIPS)!.forEach((from, i) => {
    const [left, top] = tiled ? [(i % Math.ceil(wide / across)) * across, Math.floor(i / Math.ceil(wide / across)) * down] : [0, i * down]
    for (let r = 0; r < Math.min(down, high - top); r++) {
      for (let c = 0; c < Math.min(across, wide - left); c++) values[(top + r) * wide + left + c] = view.getFloat32(from + (r * across + c) * 4, small)
    }
  })
  return { wide, high, values }
}

const LOWEST = -400

export function patched(heights: Heights): Heights {
  const { values } = heights
  let least = Infinity
  for (const value of values) if (value > LOWEST && value < least) least = value
  return { ...heights, values: values.map((value) => (value > LOWEST ? value : least === Infinity ? 0 : least)) }
}

export function sampler({ wide, high, values }: Heights, span: number) {
  return (x: number, z: number) => {
    const column = Math.min(wide - 1.001, Math.max(0, (x / span + 0.5) * wide - 0.5))
    const row = Math.min(high - 1.001, Math.max(0, (z / span + 0.5) * high - 0.5))
    const [c, r] = [Math.floor(column), Math.floor(row)]
    const [u, v] = [column - c, row - r]
    const at = r * wide + c
    return (values[at] * (1 - u) + values[at + 1] * u) * (1 - v) + (values[at + wide] * (1 - u) + values[at + wide + 1] * u) * v
  }
}

type Height = (x: number, z: number) => number

export function agreed(close: Height | null, wide: Height | null, whole: Height | null, made: Height) {
  if (!whole) return { wild: made, nearby: made, distant: () => 0, surveyed: false }
  const nearby = wide ?? whole
  return { wild: close ?? nearby, nearby, distant: whole, surveyed: true }
}

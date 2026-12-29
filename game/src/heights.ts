export interface Heights {
  wide: number
  high: number
  values: Float32Array
}

type Spot = { lon: number; lat: number }
type Read = (column: number, row: number) => number

export const TILE = 256
const [EQUATOR, FINEST] = [156543, 14]
const SHORE = -4
const BASINS = { west: -117.6, east: -114.9, south: 32.3, north: 37.1 }

export const decoded = (red: number, green: number, blue: number) => red * 256 + green + blue / 256 - 32768

export const zoomFor = (lat: number, step: number) => Math.max(0, Math.min(FINEST, Math.round(Math.log2((EQUATOR * Math.cos((lat * Math.PI) / 180)) / step))))

export function pixelAt({ lon, lat }: Spot, z: number) {
  const all = TILE * 2 ** z
  return { column: ((lon + 180) / 360) * all, row: ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * all }
}

const sunken = ({ lon, lat }: Spot) => lon > BASINS.west && lon < BASINS.east && lat > BASINS.south && lat < BASINS.north

export function gathered(back: (at: [number, number]) => Spot, span: number, side: number, z: number, read: Read): Heights {
  const values = new Float32Array(side * side)
  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) {
      const spot = back([((c + 0.5) / side - 0.5) * span, ((r + 0.5) / side - 0.5) * span])
      const { column, row } = pixelAt(spot, z)
      const [left, top] = [Math.floor(column - 0.5), Math.floor(row - 0.5)]
      const [u, v] = [column - 0.5 - left, row - 0.5 - top]
      const height = (read(left, top) * (1 - u) + read(left + 1, top) * u) * (1 - v) + (read(left, top + 1) * (1 - u) + read(left + 1, top + 1) * u) * v
      values[r * side + c] = sunken(spot) ? height : Math.max(SHORE, height)
    }
  }
  return { wide: side, high: side, values }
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

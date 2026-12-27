import type { Point, WallPhoto } from './town'

export interface Patch {
  places: number[]
  spots: number[]
  facing: number[]
  order: number[]
}

export type Tile = [left: number, bottom: number, right: number, top: number]

const WHOLE: Tile = [0, 0, 1, 1]

export function skyline({ crown, length, bottom, tall }: Pick<WallPhoto, 'crown' | 'length' | 'bottom' | 'tall'>): Point[] {
  const top = bottom + tall
  if (!crown?.length) return [[0, top], [length, top]]
  const line = crown.map(([along, up]): Point => [Math.min(length, Math.max(0, along)), Math.min(top, Math.max(bottom, up))])
  return [...(line[0][0] > 0 ? [[0, line[0][1]] as Point] : []), ...line, ...(line.at(-1)![0] < length ? [[length, line.at(-1)![1]] as Point] : [])]
}

export function reachOver({ span: [start, end], reach }: Pick<WallPhoto, 'span' | 'reach'>, from: number, to: number) {
  if (!reach?.length) return Infinity
  const bay = (at: number) => Math.min(reach.length - 1, Math.max(0, Math.floor(((at - start) / Math.max(0.01, end - start)) * reach.length)))
  return Math.max(...reach.slice(bay(from), bay(to) + 1))
}

export function patch(line: Point[], view: Pick<WallPhoto, 'length' | 'bottom' | 'tall'>, [a, b]: readonly [Point, Point], proud: number, [left, bottom, right, top]: Tile = WHOLE): Patch {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const out = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long]
  const [places, spots, facing, order]: number[][] = [[], [], [], []]
  for (const [i, [along, up]] of line.entries()) {
    const share = along / view.length
    const [x, z] = [a[0] + (b[0] - a[0]) * share + out[0] * proud, a[1] + (b[1] - a[1]) * share + out[1] * proud]
    places.push(x, view.bottom, z, x, up, z)
    facing.push(out[0], 0, out[1], out[0], 0, out[1])
    const across = left + (right - left) * share
    spots.push(across, bottom, across, bottom + ((top - bottom) * (up - view.bottom)) / view.tall)
    if (i) order.push(i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2 - 1)
  }
  return { places, spots, facing, order }
}

const SNUG = 1.35

export class Shelves {
  private rows: { y: number; tall: number; x: number }[] = []
  private used = 0
  private wide: number
  private tall: number

  constructor(wide: number, tall: number) {
    this.wide = wide
    this.tall = tall
  }

  place(wide: number, tall: number): Point | null {
    const open = this.rows.filter((row) => row.tall >= tall && row.x + wide <= this.wide).sort((one, two) => one.tall - two.tall)[0]
    const fresh = wide <= this.wide && this.used + tall <= this.tall
    const row = open && (open.tall <= tall * SNUG || !fresh) ? open : fresh ? { y: this.used, tall, x: 0 } : null
    if (!row) return null
    if (row !== open) {
      this.rows.push(row)
      this.used += tall
    }
    row.x += wide
    return [row.x - wide, row.y]
  }
}

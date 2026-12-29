export { inside } from './inside.ts'

export type Point = [number, number]

export interface Shell {
  points: Point[]
  heights: number[]
  faces: number[]
  rim: number[]
}

export interface Bay {
  share: number
  cover: 'awning' | 'metal' | 'mansard' | 'flat' | 'balcony' | null
  color: string | null
  stripe: string | null
  front: string
  fascia?: string
  base?: string
  sill?: number
  door?: number
  transom?: boolean
  pane?: number
  wall?: string
  finish?: string
  extra?: number
}

export interface Front {
  id: string
  edge: number
  wall: string
  material: string
  trim: string
  top: 'flat' | 'step' | 'arch' | 'gable' | 'tile'
  cornice: boolean
  upper: ('rect' | 'arch' | 'bay')[]
  bays: Bay[]
}

export type Section = { level: number; slope: number; down: Point; middle: number }

export interface Top {
  points: Point[]
  base: number
  height: number
  shell: Shell | null
  wall?: string | null
  material?: string | null
  scanned?: boolean
  section?: Section
}

export interface Building {
  id: string
  shell: Shell | null
  tops?: Top[]
  points: Point[]
  low: number
  floor: number
  height: number
  ridge: number | null
  roof: string
  gable: Point[] | null
  eave?: number
  name: string | null
  use?: string | null
  wall?: string | null
  material?: string | null
  seed: number
}

export interface Road {
  points: Point[]
  name: string | null
  kind: string
  width: number
  oneway?: boolean
  highway?: { pace: number; shoulders: [left: number, right: number] }
}

export interface Lots {
  stalls: [x: number, z: number, angle: number][]
  signals: [x: number, z: number, angle: number, arm: number, lanes: number][]
  queue: [x: number, z: number, angle: number][]
  parked: number[]
}

export interface Place {
  at: Point
  name: string
  kind: string | null
  what?: string | null
}

export interface TownData {
  name: string
  size: number
  grid: number
  side: number
  buildings: Building[]
  roads: Road[]
  places: Place[]
  trees: [number, number, number][]
  start?: Point
}

export interface WallPhoto {
  building: number
  edge: number
  length: number
  bottom: number
  tall: number
  crown: Point[] | null
  span: [number, number]
  reach?: number[]
  gain?: number
  color: string
  shades: (string | null)[]
  stamp: number
}

export interface Cover {
  from: number
  to: number
  top: number
  low: number
  reach: number
  bay?: number
}

export interface Shape {
  id: string
  edge: number
  offset: number
  outline: Point[]
  covers: Cover[]
}

export interface Paint {
  id: string
  edge: number
  at: [number, number, number, number]
  bottom: number
  tall: number
}

export interface PaintSheet {
  size: [number, number]
  walls: Paint[]
}

export interface Flat {
  points: number[]
  corners: number[]
}

export type Tree = [x: number, z: number, height: number, reach: number, kind: number]

export interface Street {
  walks: Flat
  corners: Flat
  paths: Flat
  trails: Flat
  crossings: [ax: number, az: number, bx: number, bz: number, painted: number][]
  trees: Tree[] | null
  lights: [x: number, z: number, height: number][] | null
  objects: StreetObject[]
  medians?: Flat
  lawns?: Flat
  shrubs?: [x: number, z: number][]
}

export type StreetObject = [kind: string, x: number, z: number]

export async function loadList<T>(name: string, file: string): Promise<T[]> {
  const reply = await fetch(`/${name}/${file}.json`)
  const found = reply.ok && reply.headers.get('content-type')?.includes('json')
  return found ? reply.json() : []
}

export function settle(data: TownData, shapes: Shape[]) {
  const buildings = new Map(data.buildings.map((building) => [building.id, building]))
  for (const { id, edge, offset } of shapes) {
    const building = buildings.get(id)
    if (!building || building.gable || building.shell || building.eave) continue
    const { points } = building
    const next = (edge + 1) % points.length
    const [a, b] = [points[edge], points[next]]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (length < 0.01) continue
    const out: Point = [(-(b[1] - a[1]) / length) * offset, ((b[0] - a[0]) / length) * offset]
    points[edge] = [a[0] + out[0], a[1] + out[1]]
    points[next] = [b[0] + out[0], b[1] + out[1]]
  }
}

const [ROAD, WALK] = [0.13, 0.27]

export class Ground {
  private data: TownData
  heights: Float32Array

  raised: ((x: number, z: number) => number) | null = null

  constructor(data: TownData, heights: Float32Array) {
    this.data = data
    this.heights = heights
  }

  floor(x: number, z: number) {
    return this.at(x, z) + (this.raised ? ROAD + (WALK - ROAD) * this.raised(x, z) : 0.16)
  }

  at(x: number, z: number): number {
    const { side, grid, size } = this.data
    const limit = side - 1.001
    const column = Math.min(limit, Math.max(0, (x + size / 2) / grid))
    const row = Math.min(limit, Math.max(0, (z + size / 2) / grid))
    const c = Math.floor(column)
    const r = Math.floor(row)
    const u = column - c
    const v = row - r
    const corner = r * side + c
    const a = this.heights[corner]
    const b = this.heights[corner + 1]
    const d = this.heights[corner + side]
    const e = this.heights[corner + side + 1]
    return u + v < 1 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v)
  }
}

export async function loadTown(name: string) {
  const [data, heights] = await Promise.all([
    fetch(`/${name}/town.json`).then((reply) => reply.json() as Promise<TownData>),
    fetch(`/${name}/terrain.bin`).then((reply) => reply.arrayBuffer()),
  ])
  return { data, ground: new Ground(data, new Float32Array(heights)) }
}

export function away(x: number, z: number, a: Point, b: Point) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const length = dx * dx + dz * dz
  const t = length ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / length)) : 0
  const px = x - a[0] - dx * t
  const pz = z - a[1] - dz * t
  return px * px + pz * pz
}

export function nearestOnSegment(x: number, z: number, a: Point, b: Point) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const length = dx * dx + dz * dz
  const t = length ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / length)) : 0
  const px = a[0] + dx * t
  const pz = a[1] + dz * t
  return { x: px, z: pz, distance: Math.hypot(x - px, z - pz) }
}

export function nearestRoad(roads: Road[], x: number, z: number) {
  let best = { road: roads[0], x: 0, z: 0, distance: Infinity, dx: 0, dz: -1 }
  let least = Infinity
  for (const road of roads) {
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1]
      const b = road.points[i]
      const gap = away(x, z, a, b)
      if (gap >= least) continue
      least = gap
      best = { road, ...nearestOnSegment(x, z, a, b), dx: b[0] - a[0], dz: b[1] - a[1] }
    }
  }
  return best
}

export class NearRoads {
  private cells = new Map<string, Road[]>()

  constructor(
    roads: Road[],
    private reach: number,
  ) {
    for (const road of roads) {
      for (let i = 1; i < road.points.length; i++) {
        const [a, b] = [road.points[i - 1], road.points[i]]
        const piece = { ...road, points: [a, b] }
        for (let x = Math.floor((Math.min(a[0], b[0]) - reach) / reach); x <= (Math.max(a[0], b[0]) + reach) / reach; x++) {
          for (let z = Math.floor((Math.min(a[1], b[1]) - reach) / reach); z <= (Math.max(a[1], b[1]) + reach) / reach; z++) {
            const key = `${x},${z}`
            if (!this.cells.has(key)) this.cells.set(key, [])
            this.cells.get(key)!.push(piece)
          }
        }
      }
    }
  }

  nearest(x: number, z: number) {
    return nearestRoad(this.cells.get(`${Math.floor(x / this.reach)},${Math.floor(z / this.reach)}`) ?? [], x, z)
  }
}


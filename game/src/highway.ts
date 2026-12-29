import * as THREE from 'three'
import type { Far } from './horizon'
import { inside } from './inside'
import { banked, clipped, Corridor, spans, type Span } from './grade'
import { forget, mapped, measured, photographed, rolling } from './land'
import { along, laneCenters } from './routes'
import { bare, candidates, flat, linesOf, SPAN, stretch, Track, type Line, type Spot, type Stretch } from './stretch'
import type { Shape } from './tiles'
import { Ground, type Building, type Flat, type Lots, type Point, type Road, type Street, type TownData, type Tree } from './town'

const [GRID, RINGS, REACH, AROUND] = [4, 120, 46, 960]
const [SIDE, PHOTO, COVER, TINT, SEEN] = [SPAN / GRID + 1, 2048, 1600, 400, [2048, 512]]
const [NEARBY, DISTANT, CLOSE] = [16000, 148000, 1.4]
const [LANE, INNER, OUTER, WAY] = [3.7, 1.2, 2.8, 1.8]
const PACES: Record<string, number> = { motorway: 31, trunk: 29, primary: 26, secondary: 24 }
const CLASSES: Record<string, { kind: string; width: number }> = { motorway: { kind: 'service', width: 10 }, trunk: { kind: 'tertiary', width: 10 }, primary: { kind: 'tertiary', width: 9 }, secondary: { kind: 'tertiary', width: 8 }, tertiary: { kind: 'tertiary', width: 7.5 }, minor: { kind: 'service', width: 6.5 }, service: { kind: 'service', width: 4.5 } }
const RAMP = 6
const CRISP = 0.7
const CHASED = 420
export const FENCED = 38
const MARGIN = 9
const ABUTMENT = 13
const [TREES, SHRUBS, CELL] = [6500, 5000, 5.5]
const [FULL, WIDEST, MOST, BOXES] = [110, 170, 90, 2500]
const TRIES = [0.5, 0.35, 0.65, 0.2, 0.8]
const WALLS = ['#d9cbb0', '#cfc6b4', '#c9b59b', '#b9c0bd', '#e4ddcf', '#a9b3a4']
const ROOFS = ['#6b5f55', '#5b5550', '#74675a', '#8a8f8c', '#5f4a40']
const TILLED = new Set(['commercial', 'industrial', 'retail', 'railway', 'residential'])

export interface Highway {
  data: TownData
  ground: Ground
  laid: Street
  lots: Lots
  photo: THREE.Texture
  cover: THREE.CanvasTexture
  tint: THREE.Texture
  far: Far
  stretch: Stretch
  carriageways: Road[]
  spans: Span[]
  corridor: Corridor
  lane: (far: number) => [Point, number]
}

const chance = (x: number, z: number) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1
const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

async function chosen(from: Spot, to: Spot) {
  const heading = (at: Spot) => {
    const [x, z] = flat(at).place([to.lon, to.lat])
    const [ax, az] = flat(at).place([from.lon, from.lat])
    return Math.atan2(x - ax, z - az)
  }
  for (const share of TRIES) {
    const middle = { lon: from.lon + (to.lon - from.lon) * share, lat: from.lat + (to.lat - from.lat) * share }
    const wide = flat(middle)
    const lines = linesOf((await mapped(wide, 60000, 9, ['transportation'])).transportation, wide.place)
    for (const spot of candidates(lines, heading(middle)).slice(0, 3)) {
      const near = flat(wide.back(spot))
      const layers = await mapped(near, SPAN, 14, ['transportation', 'transportation_name', 'building', 'landcover', 'landuse'])
      const roads = linesOf(layers.transportation, near.place)
      const found = stretch(roads, heading(middle))
      if (found) return { near, layers, roads, found }
    }
  }
  return null
}

function painted(size: number, near: { place: (at: Point) => Point }, shapes: Shape[]) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  pen.fillStyle = '#000'
  pen.fillRect(0, 0, size, size)
  pen.fillStyle = '#fff'
  for (const { kind, paths } of shapes) {
    if (kind !== 'area') continue
    pen.beginPath()
    for (const path of paths) {
      path.map(near.place).forEach(([x, z], i) => pen[i ? 'lineTo' : 'moveTo']((x / SPAN + 0.5) * size, (z / SPAN + 0.5) * size))
      pen.closePath()
    }
    pen.fill('evenodd')
  }
  const { data } = pen.getImageData(0, 0, size, size)
  return (x: number, z: number) => {
    const [c, r] = [x, z].map((at) => Math.min(size - 1, Math.max(0, Math.floor((at / SPAN + 0.5) * size))))
    return data[(r * size + c) * 4] > 127
  }
}

function shrunk(from: HTMLCanvasElement, sizes: number[]) {
  return sizes.reduce((last, size) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const pen = canvas.getContext('2d', { willReadFrequently: true })!
    pen.imageSmoothingQuality = 'high'
    pen.drawImage(last, 0, 0, size, size)
    return canvas
  }, from)
}

const pixels = (canvas: HTMLCanvasElement) => canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height).data

function reader(canvas: HTMLCanvasElement, span: number) {
  const side = canvas.width
  const data = pixels(canvas)
  return (x: number, z: number): [number, number, number] => {
    const [c, r] = [x, z].map((at) => Math.min(side - 1, Math.max(0, Math.floor((at / span + 0.5) * side))))
    const i = (r * side + c) * 4
    return [data[i], data[i + 1], data[i + 2]]
  }
}

const lush = ([r, g, b]: [number, number, number]) => (2 * g - r - b) / Math.max(1, r + g + b)
const bright = ([r, g, b]: [number, number, number]) => r * 0.3 + g * 0.6 + b * 0.1
const texture = (canvas: HTMLCanvasElement, color: boolean): THREE.CanvasTexture => {
  const made = new THREE.CanvasTexture(canvas)
  if (color) made.colorSpace = THREE.SRGBColorSpace
  return made
}

function covered(roads: Road[], hue: ReturnType<typeof reader>, built: (x: number, z: number) => boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = COVER
  const pen = canvas.getContext('2d')!
  const image = pen.createImageData(COVER, COVER)
  const { data } = image
  const step = SPAN / COVER
  for (let r = 0; r < COVER; r++) {
    for (let c = 0; c < COVER; c++) {
      const [x, z] = [(c + 0.5) * step - SPAN / 2, (r + 0.5) * step - SPAN / 2]
      const seen = hue(x, z)
      const i = (r * COVER + c) * 4
      const green = smooth(0.015, 0.1, lush(seen))
      data[i] = green * 255
      data[i + 1] = built(x, z) ? (1 - green) * 170 : 0
      data[i + 2] = data[i + 3] = 255
    }
  }
  for (const { points, width } of roads) {
    const reach = width / 2 + 5
    points.slice(1).forEach((b, k) => {
      const a = points[k]
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      const long = dx * dx + dz * dz || 1
      const at = (value: number) => Math.min(COVER - 1, Math.max(0, Math.floor((value + SPAN / 2) / step)))
      for (let r = at(Math.min(a[1], b[1]) - reach); r <= at(Math.max(a[1], b[1]) + reach); r++) {
        for (let c = at(Math.min(a[0], b[0]) - reach); c <= at(Math.max(a[0], b[0]) + reach); c++) {
          const [x, z] = [(c + 0.5) * step - SPAN / 2, (r + 0.5) * step - SPAN / 2]
          const share = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / long))
          const off = Math.hypot(a[0] + dx * share - x, a[1] + dz * share - z) - width / 2 - CRISP
          const i = (r * COVER + c) * 4 + 2
          data[i] = Math.min(data[i], 128 + Math.round(Math.min(4, Math.max(-4, off)) * 31.75))
        }
      }
    })
  }
  pen.putImageData(image, 0, 0)
  return canvas
}

function planted(sight: ReturnType<typeof reader>, hue: ReturnType<typeof reader>, wood: (x: number, z: number) => boolean, corridor: Corridor, free: (x: number, z: number, margin: number) => boolean, cold: number) {
  const trees: { tree: Tree; gap: number }[] = []
  const shrubs: { at: Point; gap: number }[] = []
  const half = Math.floor(SPAN / 2 / CELL)
  for (let r = -half; r < half; r++) {
    for (let c = -half; c < half; c++) {
      const [cx, cz] = [c * CELL, r * CELL]
      const middle = corridor.near(cx, cz)
      const gap = middle?.gap ?? 65 + chance(cz, cx) * 10
      if (gap < 10) continue
      let dark = Infinity
      let at: Point = [cx, cz]
      for (let k = 0; k < 9; k++) {
        const spot: Point = [cx + ((k % 3) - 1 + chance(cx, cz) - 0.5) * 1.6, cz + (Math.floor(k / 3) - 1 + chance(cz, cx) - 0.5) * 1.6]
        const level = bright(sight(...spot))
        if (level < dark) [dark, at] = [level, spot]
      }
      const [seen, around] = [sight(...at), hue(...at)]
      const contrast = dark / Math.max(1, bright(around))
      const [forest, luck] = [wood(...at), chance(at[0] + 3, at[1])]
      const [x, z] = [Math.round(at[0] * 10) / 10, Math.round(at[1] * 10) / 10]
      if ((forest && dark < 120 && luck < 0.8) || (dark < 78 && lush(seen) > 0.02 && contrast < 0.92)) {
        if (!free(x, z, 5)) continue
        const cone = chance(x, z + 9) < smooth(43, 51, cold)
        const high = (forest ? 9 + luck * 8 : 5 + luck * 5) * (cone ? 1.15 : 1)
        trees.push({ tree: [x, z, high, high * (cone ? 0.17 : 0.34), Number(cone)], gap })
      } else if (contrast < 0.84 && free(x, z, 2)) shrubs.push({ at: [x, z], gap })
    }
  }
  const track = (list: { gap: number }[]) => list.sort((a, b) => a.gap - b.gap)
  return { trees: (track(trees) as typeof trees).slice(0, TREES).map(({ tree }) => tree), shrubs: (track(shrubs) as typeof shrubs).slice(0, SHRUBS).map(({ at }) => at) }
}

function boxed(points: Point[]) {
  let best = { area: Infinity, x: 0, z: 0, long: 0, wide: 0, angle: 0 }
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0])
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const [us, vs] = [points.map(([x, z]) => x * cos + z * sin), points.map(([x, z]) => z * cos - x * sin)]
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)]
    const area = (u1 - u0) * (v1 - v0)
    if (area >= best.area) return
    const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2]
    best = { area, x: u * cos - v * sin, z: u * sin + v * cos, long: u1 - u0, wide: v1 - v0, angle: -angle }
  })
  return best
}

const surface = (points: Point[]) => points.reduce((sum, [x, z], i) => sum + points[(i + points.length - 1) % points.length][0] * z - x * points[(i + points.length - 1) % points.length][1], 0) / 2

function houses(shapes: Shape[], place: (at: Point) => Point, corridor: Corridor, free: (x: number, z: number, margin: number) => boolean, ground: Ground) {
  const full: { building: Building; gap: number }[] = []
  const boxes: Far['outskirts']['buildings'] = []
  const taken = new Set<string>()
  for (const { kind, paths, tags } of shapes) {
    if (kind !== 'area') continue
    for (const path of paths) {
      const points = path.map(place).filter((at, i, all) => i < all.length - 1 || Math.hypot(at[0] - all[0][0], at[1] - all[0][1]) > 0.1)
      const area = surface(points)
      if (points.length < 4 || Math.abs(area) < 40) continue
      const box = boxed(points)
      const key = `${Math.round(box.x / 6)},${Math.round(box.z / 6)}`
      if (taken.has(key) || Math.max(Math.abs(box.x), Math.abs(box.z)) > SPAN / 2 - 40) continue
      taken.add(key)
      const near = corridor.near(box.x, box.z)
      const gap = near?.gap ?? FULL
      if (points.some(([x, z]) => (corridor.near(x, z)?.gap ?? 99) < 14 || !free(x, z, 0))) continue
      const high = Math.max(3.2, Number(tags.render_height) || 4)
      const luck = chance(box.x, box.z)
      if (gap < FULL && points.length < 40) {
        if (area < 0) points.reverse()
        const levels = points.map(([x, z]) => ground.at(x, z))
        const home = Math.abs(area) < 330 && box.long * box.wide < Math.abs(area) * 1.15
        const [cos, sin] = [Math.cos(box.angle), -Math.sin(box.angle)]
        const corner = (u: number, v: number): Point => [box.x + ((cos * u * box.long) / 2 - (sin * v * box.wide) / 2), box.z + ((sin * u * box.long) / 2 + (cos * v * box.wide) / 2)]
        full.push({ gap, building: { id: `h${full.length}`, points, shell: null, low: Math.min(...levels) - 0.4, floor: Math.max(...levels) + 0.15, height: high, ridge: home ? high + Math.min(box.long, box.wide) * 0.22 : null, roof: ROOFS[Math.floor(luck * ROOFS.length)], gable: home ? (box.long > box.wide ? [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)] : [corner(1, -1), corner(1, 1), corner(-1, 1), corner(-1, -1)]) : null, name: null, use: null, seed: Math.floor(luck * 90000), wall: home ? WALLS[Math.floor(luck * WALLS.length)] : null, material: null, tops: [] } })
      } else if (boxes.length < BOXES && box.long < WIDEST) boxes.push([box.x, box.z, box.long, box.wide, box.angle, high])
    }
  }
  const kept = full.sort((a, b) => a.gap - b.gap)
  for (const { building } of kept.slice(MOST)) {
    const { x, z, long, wide, angle } = boxed(building.points)
    boxes.push([x, z, long, wide, angle, building.height])
  }
  return { buildings: kept.slice(0, MOST).map(({ building }) => building), boxes }
}

function horizon(ground: Ground, near: (x: number, z: number) => number, wide: (x: number, z: number) => number, photo: HTMLCanvasElement, distant: HTMLCanvasElement) {
  const spot = (share: number, turn: number): [Point, number] => {
    const [x, z] = [Math.cos(turn), Math.sin(turn)]
    const scale = REACH ** share
    const out = ((SPAN / 2) * scale) / Math.max(Math.abs(x), Math.abs(z))
    return [[x * out, z * out], scale]
  }
  const far = ([x, z]: Point) => smooth(0.7, 0.97, Math.max(Math.abs(x), Math.abs(z)) / (NEARBY / 2))
  const heights = new Float32Array(AROUND * RINGS)
  for (let k = 0; k < AROUND; k++) {
    const turn = (k / AROUND) * Math.PI * 2
    const [start] = spot(0, turn)
    const lift = ground.at(...start) - near(...start)
    for (let ring = 0; ring < RINGS; ring++) {
      const [at, scale] = spot(ring / (RINGS - 1), turn)
      const share = far(at)
      heights[ring * AROUND + k] = near(...at) * (1 - share) + wide(...at) * share + lift * (1 - Math.min(1, (scale - 1) / (CLOSE - 1)))
    }
  }
  const [across, down] = SEEN
  const canvas = document.createElement('canvas')
  canvas.width = across
  canvas.height = down
  const pen = canvas.getContext('2d')!
  const image = pen.createImageData(across, down)
  const [close, away] = [reader(photo, NEARBY), reader(distant, DISTANT)]
  for (let r = 0; r < down; r++) {
    for (let c = 0; c < across; c++) {
      const [at] = spot(r / (down - 1), (c / across) * Math.PI * 2)
      const share = far(at)
      const [a, b] = [close(...at), away(...at)]
      const i = (r * across + c) * 4
      for (let k = 0; k < 3; k++) image.data[i + k] = a[k] * (1 - share) + b[k] * share
      image.data[i + 3] = 255
    }
  }
  pen.putImageData(image, 0, 0)
  return { heights, map: texture(canvas, true) }
}

const none = (): Flat => ({ points: [], corners: [] })

export async function highway(from: Spot, to: Spot, step: (share: number) => void): Promise<Highway> {
  const middle = { lon: (from.lon + to.lon) / 2, lat: (from.lat + to.lat) / 2 }
  const [hx, hz] = flat(from).place([to.lon, to.lat])
  const picked = await chosen(from, to).catch(() => null)
  performance.mark('route')
  step(0.25)
  const found = picked?.found ?? bare(Math.atan2(hx, hz))
  const near = picked?.near ?? flat(middle)
  const layers = picked?.layers ?? {}
  const lines = picked?.roads ?? []
  forget()
  const elevation = (span: number, side: number, otherwise: (x: number, z: number) => number) => measured(near, span, side).catch(() => otherwise)
  const fallen = (x: number, z: number) => rolling(x, z)
  let done = 0
  const count = <T>(job: Promise<T>) => job.then((value) => {
    step(0.25 + (++done / 6) * 0.6)
    return value
  })
  const [wild, nearby, distant, photo, around, beyond] = await Promise.all([
    count(elevation(SPAN + 200, 512, fallen)),
    count(elevation(NEARBY, 400, fallen)),
    count(elevation(DISTANT, 256, () => 0)),
    count(photographed(near, SPAN, PHOTO, [13, 16])),
    count(photographed(near, NEARBY, 1024, [10, 13])),
    count(photographed(near, DISTANT, 1024, [7, 10])),
  ])
  performance.mark('land')
  const divided = found.other !== null
  const width = divided ? LANE * 2 + INNER + OUTER : LANE * 2 + WAY * 2
  const name = refOf(layers.transportation_name ?? [], near.place, found) ?? null
  const main = (points: Point[]): Road => ({ points, name, kind: 'trunk', width, oneway: divided, highway: { pace: PACES[found.kind] ?? 26, shoulders: divided ? [INNER, OUTER] : [WAY, WAY] } })
  const carriageways = [main(found.points), ...(found.other ? [main(found.other)] : [])]
  const bridges = lines.filter(({ bridge, kind, ramp }) => bridge && kind === found.kind && !ramp)
  const bridged = (x: number, z: number) => bridges.some(({ points }) => points.slice(1).some((b, i) => touching(x, z, points[i], b, 9)))
  const corridor = new Corridor(carriageways.map(({ points }) => ({ points, half: width / 2 })), wild, bridged)
  const halfOf = ({ kind, ramp }: Line) => (ramp ? RAMP : CLASSES[kind]?.width ?? 6) / 2
  const crossing = lines.filter(({ kind, ramp, bridge }) => kind in CLASSES && kind !== 'service' && !ramp && bridge)
  const over = divided ? spans(joined(crossing, lines), corridor, (line) => halfOf(line) + 1) : []
  const data: TownData = { name: 'highway', size: SPAN, grid: GRID, side: SIDE, buildings: [], roads: [], places: [], trees: [] }
  const heights = new Float32Array(SIDE * SIDE)
  const ground = new Ground(data, heights)
  for (let r = 0; r < SIDE; r++) {
    for (let c = 0; c < SIDE; c++) {
      const [x, z] = [c * GRID - SPAN / 2, r * GRID - SPAN / 2]
      const high = corridor.shape(x, z, wild(x, z))
      heights[r * SIDE + c] = over.length ? banked(x, z, high, over, corridor.near(x, z)?.gap ?? Infinity) : high
    }
  }
  const sides = lines.filter((line) => line.kind in CLASSES).flatMap((line) => {
    const mine = Math.max(Math.abs(line.points[0][0]), Math.abs(line.points[0][1])) < SPAN
    const same = line.kind === found.kind && !line.ramp && line.oneway === divided && follows(line, found)
    if (!mine || same) return []
    const margin = over.some(({ at }) => line.points.some((p, i) => i && touching(...at, line.points[i - 1], p, 6))) ? ABUTMENT : line.ramp ? 1 : divided ? MARGIN : 0.2
    return clipped(line, corridor, margin).map((points): Road => ({ points, name: null, ...CLASSES[line.kind], ...(line.ramp ? { width: RAMP } : {}) }))
  }).map((road) => ({ ...road, points: road.points.filter(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < SPAN / 2 - 12) })).filter(({ points }) => points.length > 2)
  data.roads = [...carriageways, ...sides]
  const free = clearOf(data.roads)
  const tinted = shrunk(photo, [1024, 512, 256, 128, 200, TINT])
  const [sight, hue] = [reader(photo, SPAN), reader(tinted, SPAN)]
  const wood = painted(800, near, (layers.landcover ?? []).filter(({ tags }) => tags.class === 'wood' || tags.class === 'forest'))
  const built = painted(800, near, (layers.landuse ?? []).filter(({ tags }) => TILLED.has(String(tags.class))))
  const { buildings, boxes } = houses(layers.building ?? [], near.place, corridor, free, ground)
  data.buildings = buildings
  const centre = near.back([0, 0])
  const { trees, shrubs } = planted(sight, hue, wood, corridor, free, centre.lat + Math.max(0, wild(0, 0)) / 150)
  const open = (x: number, z: number) => !buildings.some(({ points }) => inside(points, x, z))
  const laid: Street = { walks: none(), corners: none(), paths: none(), trails: none(), crossings: [], trees: trees.filter(([x, z]) => open(x, z)), lights: [], objects: [], shrubs: shrubs.filter(([x, z]) => open(x, z)) }
  const sky = horizon(ground, nearby, distant, around, beyond)
  step(1)
  return { data, ground, laid, lots: { stalls: [], signals: [], queue: [], parked: [] }, photo: texture(photo, true), cover: texture(covered(data.roads, hue, built), false), tint: texture(tinted, true), far: { ...sky, outskirts: { buildings: boxes, trees: [] }, on: (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < SPAN / 2 ? ground.at(x, z) : null) }, stretch: found, carriageways, spans: over, corridor, lane: laneOf(found, carriageways[0]) }
}

const laneOf = (path: Stretch, road: Road) => (far: number): [Point, number] => {
  const { x, z, angle } = along(path, far)
  const off = laneCenters(road, false).at(-1)!
  return [[x - Math.cos(angle) * off, z + Math.sin(angle) * off], angle]
}

export function roadAt(path: Stretch, far: number, road: Road) {
  const { x, z, angle } = along(path, far)
  return { road, x, z, distance: 0, dx: Math.sin(angle), dz: Math.cos(angle) }
}

export function bounds({ stretch: { points, marks, from, to }, corridor, carriageways: [{ width }] }: Highway) {
  const track = new Track(points, 200)
  return {
    hunted: from + CHASED,
    room: [-width / 2 - 1.5, width / 2 + 1.5] as [number, number],
    path: {
      track,
      at: (far: number, off: number) => {
        const { x, z, angle } = along({ points, marks }, far)
        return { x: x - Math.cos(angle) * off, z: z + Math.sin(angle) * off, angle }
      },
    },
    within: (x: number, z: number) => {
      const spot = track.near(x, z)
      return spot !== null && spot.far > from - 120 && (corridor.near(x, z)?.gap ?? Infinity) < FENCED
    },
    done: (x: number, z: number) => (track.near(x, z)?.far ?? 0) >= to,
  }
}

function touching(x: number, z: number, [ax, az]: Point, [bx, bz]: Point, reach: number) {
  const [dx, dz] = [bx - ax, bz - az]
  const share = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(ax + dx * share - x, az + dz * share - z) < reach
}

function joined(bridges: Line[], lines: Line[]): Line[] {
  const rest = lines.filter(({ ramp, bridge, kind }) => !ramp && !bridge && kind in CLASSES)
  const grown = (points: Point[]): Point[] => {
    const end = points.at(-1)!
    for (const { points: other } of rest) {
      for (const way of [other, [...other].reverse()]) if (Math.hypot(way[0][0] - end[0], way[0][1] - end[1]) < 3) return [...points, ...way.slice(1)]
    }
    return points
  }
  return bridges.map((line) => ({ ...line, points: grown(grown(line.points).reverse()).reverse() }))
}

function follows({ points }: Line, { points: mine, other }: Stretch) {
  const middle = points[Math.floor(points.length / 2)]
  return [mine, ...(other ? [other] : [])].some((path) => path.some((b, i) => i && touching(...middle, path[i - 1], b, 9)))
}

function clearOf(roads: Road[]) {
  const cells = new Map<string, { a: Point; b: Point; half: number }[]>()
  for (const { points, width } of roads) {
    points.slice(1).forEach((b, i) => {
      const a = points[i]
      for (let c = Math.floor((Math.min(a[0], b[0]) - 14) / 40); c <= (Math.max(a[0], b[0]) + 14) / 40; c++) {
        for (let r = Math.floor((Math.min(a[1], b[1]) - 14) / 40); r <= (Math.max(a[1], b[1]) + 14) / 40; r++) {
          const key = `${c},${r}`
          if (!cells.has(key)) cells.set(key, [])
          cells.get(key)!.push({ a, b, half: width / 2 })
        }
      }
    })
  }
  return (x: number, z: number, margin: number) => !(cells.get(`${Math.floor(x / 40)},${Math.floor(z / 40)}`) ?? []).some(({ a, b, half }) => touching(x, z, a, b, half + margin))
}

function refOf(shapes: Shape[], place: (at: Point) => Point, { points, marks, kind }: Stretch) {
  const { x, z } = along({ points, marks }, marks.at(-1)! / 2)
  const worth = ({ tags }: Shape) => Number(Boolean(tags.ref)) * 2 + Number(tags.class === kind)
  for (const { tags, paths } of [...shapes].sort((a, b) => worth(b) - worth(a))) {
    if (!tags.ref && !tags.name) continue
    if (!paths.some((path) => path.map(place).some((b, i, all) => i && touching(x, z, all[i - 1], b, 30)))) continue
    const ref = String(tags.ref ?? '').split(';')[0]
    const network = String(tags.network ?? '')
    return ref ? `${network === 'us-interstate' ? 'I ' : network === 'us-highway' ? 'US ' : ''}${ref}` : String(tags.name)
  }
  return null
}

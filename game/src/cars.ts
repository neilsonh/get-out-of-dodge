import * as THREE from 'three'
import { Herd, marked, shaded } from './herd'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { distant, eye, fittings, GEARED, lacquer, MELT, melting, pane as window, shade, shadow } from './garage/coats'
import { markOf } from './garage/plates'
import { leaning, type Rider } from './garage/riders'
import { casting } from './garage/forge'
import { whole, type Cast, type Level } from './garage/forging'
import type { Ground, Point } from './town'

type Key = [z: number, half: number, bottom: number, belt: number, roof: number]
export interface Parked {
  x: number
  z: number
  angle: number
  design: number
  color: string
  mark: number
  long: number
  half: number
  points: Point[]
  hide?: () => void
  harm?: (stage: number) => void
}

interface Spot {
  x: number
  z: number
  angle: number
  pick: number
}

export const PAINTS = ['#e4e4e0', '#dcdcd8', '#c4c6c6', '#a9adb0', '#8e9396', '#70767a', '#4b5054', '#2b2d30', '#17181a', '#141517', '#101113', '#6e1a1d', '#7c1f1f', '#1d3050', '#2f4257', '#22384a', '#7d7563', '#34413a', '#a39c8b', '#3c5a6e']
const PALE = 1.3
const [PACE, BLEND] = [1.5, 6.2]
const RING = 11
const STEP = 0.06
const ROUGH = 0.24
const BLOCKY = 0.5
const NEAR = 40
const [FINE, CLEARLY, SOLID] = [10, 32, 80]
const STAGES = [11, 32]
const ROLLING = 32
const ABOARD = 8
const CAST = 95
const CLEAR = 220
const SECTOR = 400
const GLASS = '#18211f'
const HAZE = '#5f6c71'
const CLOTHS = ['#33343a', '#4a4239', '#26272b', '#5a5148']
const CABIN = '#1b1c1f'
const CHROME = '#b9bdc0'
const LENS = '#dfe6ea'
const RUBBER = '#131416'
const DARK = '#1d1f22'
const RIM = '#9a9da1'
const LAMP = '#b4bfc7'
const TAIL = '#8f1212'
const PLATE = '#d8d8d0'
const NAMES = ['sedan', 'suv', 'pickup', 'hatch', 'van', 'boxy', 'police', 'saloon']
export const BAR = [0.33, -0.2] as const
const UNDER = 0.06

interface Design {
  share: number
  lamps: Record<'nose' | 'tail', [across: number, high: number, along: number]>
  half: number
  keys: Key[]
  pillars: number[]
  axles: [number, number]
  wheel: number
  doors: number[]
  bed?: [number, number]
}

const DESIGNS: Design[] = [
  {
    share: 0.18,
    lamps: { nose: [0.672, 0.708, 2.17], tail: [0.651, 0.816, -2.19] },
    half: 0.91,
    keys: [[-2.38, 0.62, 0.5, 0.82, 0.82], [-2.3, 0.84, 0.34, 0.95, 0.95], [-1.7, 0.9, 0.22, 1.0, 1.0], [-1.45, 0.9, 0.2, 1.0, 1.02], [-0.75, 0.91, 0.2, 0.98, 1.42], [-0.1, 0.91, 0.2, 0.96, 1.46], [0.45, 0.91, 0.2, 0.95, 1.42], [1.15, 0.9, 0.2, 0.93, 0.95], [1.9, 0.88, 0.22, 0.86, 0.86], [2.3, 0.82, 0.32, 0.78, 0.78], [2.4, 0.6, 0.46, 0.66, 0.66]],
    pillars: [-1.02, -0.12, 0.62],
    axles: [-1.4, 1.42],
    wheel: 0.33,
    doors: [-0.98, -0.1, 0.78],
  },
  {
    share: 0.23,
    lamps: { nose: [0.704, 0.9, 2.22], tail: [0.756, 0.916, -2.2] },
    half: 0.94,
    keys: [[-2.32, 0.7, 0.56, 1.0, 1.0], [-2.26, 0.88, 0.4, 1.1, 1.1], [-2.18, 0.92, 0.3, 1.1, 1.34], [-1.9, 0.94, 0.28, 1.08, 1.66], [-0.4, 0.94, 0.28, 1.06, 1.7], [0.4, 0.94, 0.28, 1.05, 1.66], [1.1, 0.93, 0.28, 1.04, 1.07], [1.8, 0.91, 0.3, 1.0, 1.0], [2.24, 0.85, 0.38, 0.94, 0.94], [2.34, 0.64, 0.52, 0.8, 0.8]],
    pillars: [-1.66, -0.9, -0.05, 0.6],
    axles: [-1.42, 1.44],
    wheel: 0.37,
    doors: [-0.94, -0.03, 0.82],
  },
  {
    share: 0.16,
    lamps: { nose: [0.775, 0.892, 2.64], tail: [0.868, 0.984, -2.71] },
    half: 0.98,
    keys: [[-2.82, 0.88, 0.6, 1.12, 1.12], [-2.74, 0.97, 0.46, 1.16, 1.16], [-0.72, 0.97, 0.4, 1.16, 1.16], [-0.66, 0.97, 0.4, 1.14, 1.74], [-0.1, 0.97, 0.4, 1.13, 1.82], [0.6, 0.97, 0.4, 1.12, 1.78], [1.25, 0.96, 0.4, 1.12, 1.16], [2.1, 0.95, 0.42, 1.1, 1.1], [2.68, 0.9, 0.48, 1.04, 1.04], [2.8, 0.72, 0.6, 0.9, 0.9]],
    pillars: [-0.6, 0.0, 0.72],
    axles: [-1.8, 1.82],
    wheel: 0.41,
    doors: [0.02, 0.9],
    bed: [-2.66, -0.78],
  },
  {
    share: 0.14,
    lamps: { nose: [0.636, 0.738, 1.84], tail: [0.655, 0.839, -1.84] },
    half: 0.87,
    keys: [[-2.02, 0.64, 0.5, 0.9, 0.9], [-1.96, 0.82, 0.34, 1.0, 1.0], [-1.9, 0.86, 0.24, 1.0, 1.2], [-1.55, 0.87, 0.22, 0.99, 1.46], [-0.3, 0.87, 0.2, 0.97, 1.5], [0.4, 0.87, 0.2, 0.96, 1.46], [1.05, 0.86, 0.2, 0.94, 0.97], [1.62, 0.84, 0.22, 0.88, 0.88], [1.98, 0.78, 0.32, 0.8, 0.8], [2.06, 0.58, 0.46, 0.68, 0.68]],
    pillars: [-1.4, -0.2, 0.55],
    axles: [-1.24, 1.26],
    wheel: 0.32,
    doors: [-0.18, 0.74],
  },
  {
    share: 0.09,
    lamps: { nose: [0.67, 0.75, 2.35], tail: [0.85, 0.935, -2.42] },
    half: 0.98,
    keys: [[-2.52, 0.74, 0.5, 1.02, 1.02], [-2.46, 0.92, 0.36, 1.08, 1.12], [-2.38, 0.96, 0.26, 1.08, 1.5], [-2.2, 0.98, 0.24, 1.07, 1.74], [-0.6, 0.98, 0.24, 1.04, 1.79], [0.5, 0.98, 0.24, 1.03, 1.72], [1.55, 0.96, 0.24, 1.02, 1.05], [2.05, 0.93, 0.26, 0.94, 0.94], [2.42, 0.86, 0.34, 0.84, 0.84], [2.52, 0.64, 0.48, 0.72, 0.72]],
    pillars: [-2.02, -1.1, 0.02, 0.92],
    axles: [-1.52, 1.54],
    wheel: 0.35,
    doors: [-1.12, 0.04, 1.06],
  },
  {
    share: 0.09,
    lamps: { nose: [0.69, 0.887, 2.02], tail: [0.775, 0.955, -2.06] },
    half: 0.93,
    keys: [[-2.16, 0.86, 0.6, 1.14, 1.14], [-2.12, 0.91, 0.46, 1.16, 1.3], [-2.08, 0.93, 0.4, 1.16, 1.78], [-1.9, 0.93, 0.38, 1.15, 1.84], [-0.2, 0.93, 0.38, 1.14, 1.86], [0.5, 0.93, 0.38, 1.14, 1.84], [0.86, 0.93, 0.38, 1.13, 1.17], [1.5, 0.92, 0.4, 1.12, 1.12], [2.06, 0.9, 0.46, 1.08, 1.08], [2.14, 0.8, 0.58, 1.0, 1.0]],
    pillars: [-1.88, -1.0, -0.08, 0.62],
    axles: [-1.34, 1.38],
    wheel: 0.41,
    doors: [-1.0, -0.06, 0.74],
  },
]

export const POLICE = DESIGNS.push({ ...DESIGNS[1], share: 0, lamps: { nose: [0.73, 0.909, 2.24], tail: [0.756, 0.916, -2.2] } }) - 1
DESIGNS.push({
  share: 0.11,
  lamps: { nose: [0.624, 0.681, 2.32], tail: [0.597, 0.74, -2.34] },
  half: 0.9,
  keys: [[-2.46, 0.78, 0.4, 0.94, 0.94], [-2.4, 0.87, 0.3, 0.98, 0.98], [-1.75, 0.89, 0.24, 1.0, 1.0], [-1.6, 0.9, 0.22, 0.99, 1.02], [-1.15, 0.9, 0.22, 0.98, 1.37], [-0.4, 0.9, 0.22, 0.97, 1.41], [0.4, 0.9, 0.22, 0.965, 1.39], [1.16, 0.9, 0.22, 0.96, 0.97], [1.9, 0.89, 0.24, 0.94, 0.94], [2.38, 0.86, 0.3, 0.9, 0.9], [2.46, 0.78, 0.4, 0.84, 0.84]],
  pillars: [-1.08, -0.08, 0.66],
  axles: [-1.42, 1.45],
  wheel: 0.33,
  doors: [-0.96, 0, 1],
})
const LETTERS = ['1110111010001110111011100', '1010101010000100100010000', '1110101010000100100011000', '1000101010000100100010000', '1000111011101110111011100']

export const DESIGNED = DESIGNS.map(({ keys, half, lamps }) => ({ long: keys[keys.length - 1][0] - keys[0][0], half, ...lamps, bar: Math.max(...keys.map((key) => key[4])) + 0.13 }))

function stations(design: Design, step: number) {
  const keys = design.keys.map((key) => [...key] as Key)
  for (const [end, inner] of [[0, 1], [keys.length - 1, keys.length - 2]]) {
    keys[end][1] = Math.max(keys[end][1], design.half * 0.84)
    keys[end][2] = keys[inner][2] + 0.05
  }
  const [from, to] = [keys[0][0], keys[keys.length - 1][0]]
  const count = Math.round((to - from) / step)
  let rows: Key[] = []
  for (let i = 0; i <= count; i++) {
    const z = from + ((to - from) * i) / count
    const found = keys.findIndex((key) => key[0] >= z)
    const next = found < 1 ? (found ? keys.length - 1 : 1) : found
    const [a, b] = [keys[next - 1], keys[next]]
    const t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0])))
    rows.push(a.map((value, k) => value + (b[k] - value) * t) as Key)
  }
  for (let pass = 0; pass < 3; pass++) {
    rows = rows.map((row, i) => {
      const [before, after] = [rows[Math.max(0, i - 1)], rows[Math.min(count, i + 1)]]
      return row.map((value, k) => (k ? (before[k] + value * 2 + after[k]) / 4 : value)) as Key
    })
  }
  return rows.map((row) => (row[4] = Math.max(row[4], row[3]), row))
}

function ring([z, half, bottom, belt, roof]: Key, design: Design) {
  const tall = roof - belt
  const open = Math.min(1, tall / 0.12)
  const edge = half * 0.92 - tall * 0.2
  const crown = 0.035
  const points: [number, number][] = [
    [0, bottom],
    [half * 0.8, bottom],
    [half * 0.975, bottom + 0.07],
    [half, bottom + (belt - bottom) * 0.55],
    [half * 0.985, belt - 0.05],
    [half * 0.95, belt],
    [half * 0.92, belt + 0.025 * open],
    [edge + 0.015, belt + Math.max(0, tall - 0.07)],
    [edge - 0.07, roof - 0.012 * open],
    [edge * 0.5, roof + crown * 0.8],
    [0, roof + crown],
  ]
  for (const axle of design.axles) {
    const reach = design.wheel + 0.075
    const gap = Math.abs(z - axle)
    if (gap >= reach) continue
    const arch = design.wheel + Math.sqrt(reach * reach - gap * gap)
    points[1][1] = points[2][1] = Math.max(points[2][1], arch)
    points[3][1] = Math.min(belt - 0.08, Math.max(points[3][1], arch + 0.04))
  }
  return points
}

function shell(design: Design, step: number) {
  const close = step === STEP
  const rows = stations(design, step)
  const full = Math.max(...rows.map((row) => row[4] - row[3]))
  const paint = { points: [] as number[], colors: [] as number[] }
  const glass = { points: [] as number[] }
  const lamps = { points: [] as number[], colors: [] as number[] }
  const [tailLamp, headLamp] = [new THREE.Color(TAIL), new THREE.Color('#7f888e')]
  const rings = rows.map((row) => ring(row, design))
  const corner = (i: number, k: number, side: number) => [rings[i][k][0] * side, rings[i][k][1], rows[i][0]]
  for (let i = 1; i < rows.length; i++) {
    const z = (rows[i][0] + rows[i - 1][0]) / 2
    const tall = (rows[i][4] - rows[i][3] + rows[i - 1][4] - rows[i - 1][3]) / 2
    const sloped = tall > 0.14 && tall < full - 0.035
    const pillar = design.pillars.some((at) => Math.abs(z - at) < 0.055)
    for (let k = 0; k < RING - 1; k++) {
      const clear = tall > 0.14 && ((k === 6 && !pillar) || (k >= 8 && sloped))
      for (const side of [1, -1]) {
        const [a, b, c, d] = [corner(i - 1, k, side), corner(i - 1, k + 1, side), corner(i, k + 1, side), corner(i, k, side)]
        const faces = side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]
        const lamp = k === 3 && close ? (z < rows[0][0] + 0.3 ? tailLamp : z > rows[rows.length - 1][0] - 0.24 ? headLamp : null) : null
        if (lamp) {
          lamps.points.push(...faces.flat())
          for (let n = 0; n < 6; n++) lamps.colors.push(lamp.r, lamp.g, lamp.b)
        } else if (clear) glass.points.push(...faces.flat())
        else {
          paint.points.push(...faces.flat())
          const white = design !== DESIGNS[POLICE] || (z > -0.95 && z < 0.86 && k > 1) || k > 7
          const shade = k < 2 ? UNDER : k === 5 && tall > 0.14 ? 0.12 : white ? 1 : 0.025
          for (let n = 0; n < 18; n++) paint.colors.push(shade)
        }
      }
    }
  }
  for (const [i, flip] of [[0, 1], [rows.length - 1, -1]] as const) {
    for (let k = 0; k < RING - 1; k++) {
      for (const side of [1, -1]) {
        const [a, b] = [corner(i, k, side), corner(i, k + 1, side)]
        const middle = [0, (rings[i][0][1] + rings[i][RING - 1][1]) / 2, rows[i][0]]
        paint.points.push(...(side * flip > 0 ? [middle, b, a] : [middle, a, b]).flat())
        for (let n = 0; n < 9; n++) paint.colors.push(1)
      }
    }
  }
  const body = new THREE.BufferGeometry()
  body.setAttribute('position', new THREE.Float32BufferAttribute(paint.points, 3))
  body.setAttribute('color', new THREE.Float32BufferAttribute(paint.colors, 3))
  const windows = new THREE.BufferGeometry()
  windows.setAttribute('position', new THREE.Float32BufferAttribute(glass.points, 3))
  const lights = new THREE.BufferGeometry()
  lights.setAttribute('position', new THREE.Float32BufferAttribute(lamps.points, 3))
  lights.setAttribute('color', new THREE.Float32BufferAttribute(lamps.colors, 3))
  return { body: smooth(body), windows: smooth(windows), lights: close ? smooth(lights) : null, rows }
}

function smooth(geometry: THREE.BufferGeometry) {
  const points = geometry.getAttribute('position')
  const sums = new Map<string, THREE.Vector3>()
  const key = (i: number) => `${Math.round(points.getX(i) * 500)},${Math.round(points.getY(i) * 500)},${Math.round(points.getZ(i) * 500)}`
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let i = 0; i < points.count; i += 3) {
    a.fromBufferAttribute(points, i)
    b.fromBufferAttribute(points, i + 1).sub(a)
    c.fromBufferAttribute(points, i + 2).sub(a)
    const face = b.cross(c)
    for (let n = 0; n < 3; n++) {
      const spot = key(i + n)
      if (!sums.has(spot)) sums.set(spot, new THREE.Vector3())
      sums.get(spot)!.add(face)
    }
  }
  const normals = new Float32Array(points.count * 3)
  for (let i = 0; i < points.count; i++) sums.get(key(i))!.clone().normalize().toArray(normals, i * 3)
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  return geometry
}

function tinted(geometry: THREE.BufferGeometry, color: string) {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry
  const { r, g, b } = new THREE.Color(color)
  const count = plain.getAttribute('position').count
  plain.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3))
  plain.deleteAttribute('uv')
  return plain
}

function box(x: number, y: number, z: number, wide: number, tall: number, long: number, color: string) {
  return tinted(new THREE.BoxGeometry(wide, tall, long).translate(x, y, z), color)
}

function wheels(design: Design, close: boolean) {
  const { half, wheel } = design
  const parts: THREE.BufferGeometry[] = []
  for (const z of design.axles) {
    for (const side of [-1, 1]) {
      if (!close) {
        const round = (radius: number, wide: number, out: number) => new THREE.CylinderGeometry(radius, radius, wide, 10).rotateZ(Math.PI / 2).translate(side * (half - 0.13 + out), wheel, z)
        parts.push(tinted(round(wheel, 0.22, 0), RUBBER), tinted(round(wheel * 0.55, 0.03, 0.11), RIM))
        continue
      }
      const at = side * (half - 0.13)
      const turned = (geometry: THREE.BufferGeometry, out: number) => geometry.rotateZ((-side * Math.PI) / 2).translate(at + side * out, wheel, z)
      const tire = new THREE.LatheGeometry(
        [[wheel * 0.62, -0.11], [wheel * 0.93, -0.11], [wheel, -0.07], [wheel, 0.07], [wheel * 0.93, 0.11], [wheel * 0.62, 0.11]].map(([r, y]) => new THREE.Vector2(r, y)),
        22,
      )
      parts.push(tinted(turned(tire, 0), RUBBER))
      parts.push(tinted(turned(new THREE.CylinderGeometry(wheel * 0.63, wheel * 0.63, 0.04, 20), 0.075), DARK))
      for (let spoke = 0; spoke < 5; spoke++) {
        const arm = new THREE.BoxGeometry(wheel * 0.17, 0.03, wheel * 0.6).translate(0, 0, wheel * 0.31).rotateY((spoke / 5) * Math.PI * 2)
        parts.push(tinted(turned(arm, 0.092), RIM))
      }
      parts.push(tinted(turned(new THREE.CylinderGeometry(wheel * 0.17, wheel * 0.17, 0.04, 12), 0.095), RIM))
      parts.push(tinted(turned(new THREE.TorusGeometry(wheel * 0.61, 0.018, 6, 22).rotateX(Math.PI / 2), 0.094), RIM))
    }
  }
  return parts
}

function cabin(design: Design, rows: Key[], close: boolean) {
  const full = Math.max(...rows.map((row) => row[4] - row[3]))
  const open = rows.filter((row) => row[4] - row[3] > 0.14)
  const covered = rows.filter((row) => row[4] - row[3] > full - 0.05)
  const [from, to] = [open[0][0], open[open.length - 1][0]]
  const middle = open[Math.floor(open.length / 2)]
  const [belt, wide] = [middle[3], middle[1] * 1.7]
  const [start, end] = [covered[0][0], covered[covered.length - 1][0]]
  const parts = [
    box(0, belt - 0.32, (from + to) / 2, wide, 0.34, to - from - 0.16, CABIN),
    box(0, middle[4] - 0.045, (start + end) / 2, wide * 0.78, 0.02, Math.max(0.3, end - start), '#55524c'),
  ]
  if (!close) {
    parts.push(box(0, belt + 0.05, (from + to) / 2 - 0.1, wide * 0.85, 0.42, (to - from) * 0.5, CABIN))
    return parts
  }
  const cloth = CLOTHS[DESIGNS.indexOf(design) % CLOTHS.length]
  const front = design.pillars[design.pillars.length - 1] - 0.72
  const over = (z: number) => rows.reduce((best, next) => (Math.abs(next[0] - z) < Math.abs(best[0] - z) ? next : best))
  const room = (z: number) => over(z)[4] - over(z)[3]
  const seat = (x: number, z: number, across: number) => {
    const back = new THREE.BoxGeometry(across, 0.62, 0.13).rotateX(-0.22).translate(x, belt + 0.02, z)
    parts.push(tinted(back, cloth))
    if (room(z - 0.16) < 0.54) return
    for (const at of across > 0.7 ? [-0.36, 0.36] : [0]) parts.push(tinted(new THREE.BoxGeometry(0.25, 0.17, 0.09).rotateX(-0.15).translate(x + at, belt + 0.4, z - 0.09), cloth))
  }
  for (const side of [-1, 1]) seat(side * 0.37, front, 0.5)
  const bench = Math.max(front - 0.82, (open.find((row) => row[4] - row[3] > 0.42)?.[0] ?? front) + 0.12)
  if (front - bench > 0.55) seat(0, bench, wide * 0.8)
  const dash = design.pillars[design.pillars.length - 1] + 0.2
  parts.push(box(0, belt - 0.07, dash, wide * 0.95, 0.16, 0.42, '#202124'))
  parts.push(tinted(new THREE.TorusGeometry(0.17, 0.016, 6, 18).rotateX(-0.4).translate(0.37, belt + 0.02, dash - 0.32), '#101113'))
  return parts
}

function build(design: Design, close: boolean) {
  const { half } = design
  const { body, windows, lights, rows } = shell(design, close ? STEP : ROUGH)
  const row = (z: number) => rows.reduce((best, next) => (Math.abs(next[0] - z) < Math.abs(best[0] - z) ? next : best))
  const [back, front] = [rows[0][0], rows[rows.length - 1][0]]
  const round = wheels(design, close)
  const rolls = round.reduce((sum, part) => sum + part.getAttribute('position').count, 0)
  const trim = [...round, ...cabin(design, rows, close)]
  const nose = row(front - 0.16)
  const tail = row(back + 0.16)
  const [grille, tall] = [nose[1] * 1.02, design.wheel > 0.35 ? 0.2 : 0.14]
  trim.push(box(0, nose[3] - 0.2, front - 0.07, grille, tall, 0.17, '#0c0d0e'))
  if (close) {
    for (let i = 0; i < 4; i++) trim.push(box(0, nose[3] - 0.2 + tall * ((i + 0.5) / 4 - 0.5), front + 0.016, grille * 0.96, 0.012, 0.012, i % 3 ? '#3a3d40' : CHROME))
    trim.push(box(0, nose[3] - 0.2, front + 0.022, 0.13, 0.07, 0.014, CHROME))
    trim.push(box(0, nose[2] + 0.24, front + 0.02, 0.31, 0.15, 0.02, PLATE))
    for (const side of [-1, 1]) {
      const sill = row(0)
      trim.push(box(side * sill[1] * 0.965, sill[2] + 0.06, (design.axles[0] + design.axles[1]) / 2, 0.06, 0.09, design.axles[1] - design.axles[0] - design.wheel * 2.3, DARK))
    }
    trim.push(box(0, tail[2] + 0.06, back + 0.05, tail[1] * 1.5, 0.12, 0.13, DARK))
  }
  if (lights) trim.push(lights)
  trim.push(box(0, nose[2] + 0.1, front - 0.07, nose[1] * 1.3, 0.1, 0.17, DARK))
  trim.push(box(0, tail[2] + 0.18, back + 0.04, 0.31, 0.15, 0.1, PLATE))
  for (const side of [-1, 1]) {
    trim.push(box(side * (nose[1] - 0.23), nose[3] - 0.17, front - 0.12, 0.34, 0.13, 0.26, close ? '#23272a' : LAMP))
    trim.push(box(side * (tail[1] - 0.16), tail[3] - 0.19, back + 0.045, 0.3, 0.16, 0.11, TAIL))
    if (close) {
      for (const at of [0.12, 0.27]) trim.push(tinted(new THREE.CylinderGeometry(0.048, 0.04, 0.03, 14).rotateX(Math.PI / 2).translate(side * (nose[1] - at), nose[3] - 0.17, front + 0.012), LENS))
      trim.push(box(side * (tail[1] - 0.24), tail[3] - 0.22, back - 0.012, 0.1, 0.05, 0.02, '#d9d4cc'))
    }
    const cowl = row(design.pillars[design.pillars.length - 1] + 0.32)
    trim.push(box(side * (cowl[1] + 0.07), cowl[3] + 0.07, cowl[0], 0.16, 0.11, 0.08, DARK))
    for (const z of design.doors) {
      const at = row(z)
      trim.push(box(side * (at[1] * 0.995), (at[2] + at[3]) / 2 + 0.05, z, 0.012, at[3] - at[2] - 0.22, 0.012, DARK))
      trim.push(box(side * (at[1] * 0.99 + 0.012), at[3] - 0.13, z - 0.2, 0.02, 0.028, 0.15, DARK))
    }
  }
  if (design.bed) {
    const [from, to] = design.bed
    trim.push(box(0, row(from)[3] + 0.02, (from + to) / 2, half * 1.78, 0.05, to - from, DARK))
  }
  if (design === DESIGNS[POLICE]) trim.push(...patrol(row, front, close))
  const well = design.axles.map((z) => box(0, design.wheel + 0.12, z, half * 1.6, design.wheel * 1.5, design.wheel * 2.1, '#070708'))
  trim.push(...well)
  return { paint: body, glass: windows, trim: mergeGeometries(trim.map((part) => (part.index ? part.toNonIndexed() : part))), rolls }
}

function patrol(row: (z: number) => Key, front: number, close: boolean) {
  const [top, nose] = [row(BAR[1])[4] + 0.09, row(front - 0.16)]
  const parts = [
    box(0, top - 0.04, BAR[1], 1.16, 0.05, 0.2, DARK),
    ...[-1, 1].flatMap((side) => [box(side * 0.33, top + 0.03, BAR[1], 0.46, 0.1, 0.24, side > 0 ? '#c01818' : '#1838d0'), box(side * 0.3, nose[2] + 0.28, front + 0.09, 0.05, 0.5, 0.06, DARK)]),
    box(0, nose[2] + 0.42, front + 0.1, 0.9, 0.05, 0.05, DARK),
    box(0, nose[2] + 0.16, front + 0.1, 0.9, 0.05, 0.05, DARK),
  ]
  if (!close) return parts
  const dot = 0.043
  for (const side of [-1, 1]) {
    LETTERS.forEach((line, i) => {
      for (const { index, 0: run } of line.matchAll(/1+/g)) parts.push(box(side * (row(0)[1] + 0.006), 0.92 - i * dot * 1.25, -side * (index + run.length / 2 - line.length / 2) * dot, 0.012, dot * 1.25, run.length * dot, '#10131a'))
    })
  }
  return parts
}

function speck(design: Design) {
  const { body, windows, rows } = shell(design, BLOCKY)
  const [back, front] = [rows[0], rows[rows.length - 1]]
  const trim = [...design.axles.map((z) => box(0, design.wheel, z, design.half * 1.9, design.wheel * 1.8, design.wheel * 1.8, RUBBER)), ...cabin(design, rows, false)]
  for (const side of [-1, 1]) {
    trim.push(box(side * design.half * 0.72, front[3] - 0.12, front[0] - 0.12, 0.4, 0.13, 0.27, LAMP))
    trim.push(box(side * design.half * 0.76, back[3] - 0.17, back[0] + 0.12, 0.32, 0.15, 0.27, TAIL))
  }
  if (design.bed) trim.push(box(0, design.keys[1][3] + 0.02, (design.bed[0] + design.bed[1]) / 2, design.half * 1.78, 0.05, design.bed[1] - design.bed[0], DARK))
  return { paint: body, glass: windows, trim: mergeGeometries(trim) }
}

function outline(keys: Key[]) {
  const rows = keys.slice(1, -1)
  let i = 1
  while (i < rows.length - 1) {
    const [before, row, after] = [rows[i - 1], rows[i], rows[i + 1]]
    const t = (row[0] - before[0]) / (after[0] - before[0])
    if ([1, 3, 4].every((k) => Math.abs(before[k] + (after[k] - before[k]) * t - row[k]) < 0.05)) rows.splice(i, 1)
    else i++
  }
  return rows
}

function dot({ keys, half, wheel, axles, bed }: Design) {
  const rows = outline(keys)
  const full = Math.max(...rows.map((row) => row[4] - row[3]))
  const [body, glass]: [number[], number[]] = [[], []]
  const face = (into: number[], side: number, [a, b, c, d]: number[][]) => into.push(...(side > 0 ? [a, b, c, a, c, d] : [a, d, c, a, c, b]).flat())
  const at = ([z, wide, bottom, belt, roof]: Key, side: number) => ({ low: [side * wide, bottom, z], belt: [side * wide, belt, z], top: [side * (wide * 0.92 - (roof - belt) * 0.2), roof, z] })
  for (let i = 1; i < rows.length; i++) {
    const [behind, ahead] = [rows[i - 1], rows[i]]
    const tall = (ahead[4] - ahead[3] + behind[4] - behind[3]) / 2
    const spot = tall > 0.1 ? 'top' : 'belt'
    for (const side of [1, -1]) {
      const [back, front] = [at(behind, side), at(ahead, side)]
      face(body, side, [back.low, back.belt, front.belt, front.low])
      if (tall > 0.1) face(glass, side, [back.belt, back.top, front.top, front.belt])
    }
    face(tall > 0.1 && tall < full - 0.1 ? glass : body, 1, [at(behind, -1)[spot], at(ahead, -1)[spot], at(ahead, 1)[spot], at(behind, 1)[spot]])
  }
  for (const [row, side] of [[rows[rows.length - 1], 1], [rows[0], -1]] as const) face(body, side, [at(row, -1).low, at(row, 1).low, at(row, 1).belt, at(row, -1).belt])
  const solid = (points: number[], color: string) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    return tinted(smooth(geometry), color)
  }
  const [z, wide, , belt] = rows[0]
  const lamps = [1, -1].map((side) => tinted(new THREE.PlaneGeometry(0.32, 0.16).rotateY(Math.PI).translate(side * wide * 0.78, belt - 0.16, z - 0.02), TAIL))
  const trim = [solid(glass, HAZE), ...lamps, ...axles.map((axle) => box(0, wheel, axle, half * 2.03, wheel * 1.8, wheel * 1.8, RUBBER))]
  if (bed) trim.push(box(0, keys[1][3] + 0.02, (bed[0] + bed[1]) / 2, half * 1.78, 0.05, bed[1] - bed[0], DARK))
  return { paint: solid(body, '#ffffff'), trim: mergeGeometries(trim) }
}

function coated(color: string, into = new THREE.Color()) {
  into.set(color)
  return into.multiplyScalar(1 / (1 + PALE * (into.r * 0.2126 + into.g * 0.7152 + into.b * 0.0722)))
}

function pane() {
  const glass = new THREE.MeshStandardMaterial({ color: GLASS, roughness: 0.04, metalness: 0, envMapIntensity: 1.6, transparent: true, opacity: 0.5 })
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float glance = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
      diffuseColor.a = mix(0.62, 0.86, glance);
      outgoingLight += reflectedLight.indirectSpecular * (0.6 + glance * 0.7);
      #include <opaque_fragment>`,
    )
  }
  glass.customProgramCacheKey = () => 'car-glass'
  return glass
}

function materials() {
  return {
    paint: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1 }),
    glass: pane(),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 }),
  }
}

interface Model {
  levels: Level[]
  stages: number[]
  paint: THREE.Material
  glass: THREE.Material
  trim: THREE.Material
  under: THREE.BufferGeometry | null
  far: { shape: THREE.BufferGeometry; cast: THREE.BufferGeometry; material: THREE.Material } | null
  helm: THREE.Vector3
}

const PARTS = ['paint', 'glass', 'trim'] as const
const models = new Map<Design, Model>()
let dark: THREE.Material | null = null

function filled(geometry: THREE.BufferGeometry, name: string, values: number[]) {
  if (!geometry.getAttribute(name)) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * values.length).map((_, i) => values[i % values.length]), values.length))
  return geometry
}

function modelled(design: Design): Model {
  const known = models.get(design)
  if (known) return known
  const made = casting(NAMES[DESIGNS.indexOf(design)])
  const model = made ? forged(design, made) : plain(design)
  models.set(design, model)
  return model
}

function forged(design: Design, { levels, whole: shape, hull, carved, coat, hub, helm }: Cast): Model {
  const { keys, half } = design
  const long = keys[keys.length - 1][0] - keys[0][0]
  const tall = Math.max(...keys.map((key) => key[4] - key[3]))
  const { 3: belt } = keys.find((key) => key[4] - key[3] === tall)!
  const size = [long, half, belt + tall * 0.55]
  return {
    levels: levels.slice(0, 2),
    stages: STAGES,
    paint: lacquer(carved, coat, size),
    glass: window(size),
    trim: fittings(hub, size, helm, design !== DESIGNS[POLICE]),
    under: shade(long, half),
    far: { shape, cast: hull, material: distant(coat) },
    helm: new THREE.Vector3(...helm),
  }
}

function plain(design: Design): Model {
  const { paint, glass, trim } = materials()
  const levels = [true, false].map((close) => {
    const parts = build(design, close)
    return { ...parts, trim: rolling(parts.trim, design, parts.rolls) }
  })
  return { levels, stages: [ROLLING], paint, glass, trim: spinning(trim, design.wheel), under: null, far: null, helm: seat(design) }
}

export type Steered = THREE.Group & { roll: (far: number, turn: number) => void; hurt: (stage: number) => void; seat: (rider: Rider | null, place?: number) => void; sill: (place: number) => THREE.Vector3 }

const BEHIND = 0.85
const [SILL, ABOVE, EYES] = [0.02, 0.16, 1.63]

export function carBody(design: number, color: string, mark = 0) {
  const shape = DESIGNS[design] ?? DESIGNS[0]
  const model = modelled(shape)
  const body = new THREE.Group() as Steered
  const spun = new THREE.InstancedBufferAttribute(new Float32Array(2), 2)
  const marks = new THREE.InstancedBufferAttribute(new Float32Array([mark, 0]), 2)
  for (const part of PARTS) {
    const geometry = marked(model.levels[0][part], 1)
    geometry.setAttribute('mark', marks)
    if (part === 'trim') geometry.setAttribute('spun', spun)
    const mesh = new THREE.InstancedMesh(geometry, model[part], 1)
    mesh.setMatrixAt(0, new THREE.Matrix4())
    if (part === 'paint') mesh.setColorAt(0, coated(color))
    mesh.castShadow = !model.far
    mesh.receiveShadow = true
    body.add(mesh)
  }
  if (model.under) body.add(new THREE.Mesh(model.under, (dark ??= shadow())))
  if (model.far) {
    const { mesh, hold } = shaded(model.far.cast, 1)
    mesh.setMatrixAt(0, new THREE.Matrix4())
    hold(1)
    body.add(mesh)
  }
  const aboard: (THREE.Mesh | null)[] = []
  body.roll = (far, turn) => {
    spun.setXY(0, (far / shape.wheel) % (Math.PI * 2), turn)
    spun.needsUpdate = true
    const [driver] = aboard
    if (driver?.morphTargetInfluences) leaning(turn * GEARED).forEach((share, i) => (driver.morphTargetInfluences![i] = share))
  }
  body.hurt = (stage) => {
    if (marks.getY(0) === stage) return
    marks.setY(0, stage)
    marks.needsUpdate = true
  }
  body.sill = (place) => {
    const side = place % 2 ? -1 : 1
    return new THREE.Vector3(side * (shape.half - SILL), DESIGNED[design].bar + ABOVE - EYES, model.helm.z - (place > 1 ? BEHIND : 0))
  }
  body.seat = (rider, place = 0) => {
    const before = aboard[place]
    if (before) body.remove(before)
    const sat = (aboard[place] = rider && new THREE.Mesh(rider.geometry, rider.materials))
    if (!sat) return
    sat.position.copy(model.helm)
    if (place % 2) sat.position.x *= -1
    if (place > 1) sat.position.z -= BEHIND
    sat.receiveShadow = true
    body.add(sat)
  }
  return body
}

export interface Rolling {
  design: number
  color: string
  matrix: THREE.Matrix4
  away: number
  far: number
  who: number
  hurt: number
}

function rolling(geometry: THREE.BufferGeometry, design: Design, rolls: number) {
  const places = geometry.getAttribute('position')
  const hubs = new Float32Array(places.count)
  for (let i = 0; i < rolls; i++) hubs[i] = design.axles.reduce((best, z) => (Math.abs(places.getZ(i) - z) < Math.abs(places.getZ(i) - best) ? z : best))
  geometry.setAttribute('hub', new THREE.BufferAttribute(hubs, 1))
  return geometry
}

function spinning(trim: THREE.MeshStandardMaterial, high: number) {
  const material = trim.clone()
  const turn = (name: string, center: string) => `if (hub != 0.0) { float s = sin(spun.x), c = cos(spun.x); ${name}.yz = mat2(c, s, -s, c) * (${name}.yz - ${center}) + ${center}; }`
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute float hub;\nattribute vec2 spun;\nvoid main() {')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${turn('objectNormal', 'vec2(0.0)')}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${turn('transformed', `vec2(${high.toFixed(3)}, hub)`)}`)
  }
  material.customProgramCacheKey = () => `wheels-${high.toFixed(3)}`
  return material
}

function seat(design: Design) {
  const open = design.keys.filter((key) => key[4] - key[3] > 0.14)
  const middle = open[Math.floor(open.length / 2)]
  return new THREE.Vector3(design.half * 0.4, Math.min(middle[3] + 0.02, middle[4] - 0.42), design.pillars[design.pillars.length - 1] - 0.12)
}

function melted(material: THREE.Material) {
  const own = material.clone()
  own.onBeforeCompile = (shader) => melting(shader)
  own.customProgramCacheKey = () => 'rider'
  return own
}

function crew(scene: THREE.Scene, riders: Rider[]) {
  const all = riders.map(({ geometry, materials }) => {
    const mesh = new THREE.InstancedMesh(geometry, materials.map(melted), ABOARD)
    mesh.receiveShadow = true
    mesh.frustumCulled = mesh.visible = false
    scene.add(mesh)
    return mesh
  })
  return (seated: { who: number; at: THREE.Matrix4 }[]) =>
    all.forEach((mesh, i) => {
      const mine = seated.filter(({ who }) => who % all.length === i).slice(0, ABOARD)
      mine.forEach(({ at }, k) => mesh.setMatrixAt(k, at))
      mesh.count = mine.length
      mesh.visible = mine.length > 0
      mesh.instanceMatrix.needsUpdate = mine.length > 0
    })
}

export function addConvoy(scene: THREE.Scene, riders: { civil: Rider[]; police: Rider[] }, room = 32) {
  const color = new THREE.Color()
  const [civil, police] = [crew(scene, riders.civil), crew(scene, riders.police)]
  const ranks = DESIGNS.map((design) => {
    const { levels, stages, under, far, paint, glass, trim } = modelled(design)
    const skin = { paint, glass, trim }
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, tinted = false, cast = !far) => {
      const mesh = new THREE.InstancedMesh(marked(geometry, room), material, room)
      if (tinted) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3)
      mesh.castShadow = cast
      mesh.receiveShadow = true
      mesh.frustumCulled = mesh.visible = false
      scene.add(mesh)
      return mesh
    }
    const ranked = levels.map((level, i) => {
      const meshes = PARTS.map((part) => add(level[part], skin[part], part === 'paint'))
      meshes[2].geometry = marked(meshes[2].geometry, room, 'spun')
      if (under) meshes.push(add(under, (dark ??= shadow()), false, false))
      return { meshes, from: stages[i - 1] ?? 0, to: stages[i] ?? Infinity }
    })
    if (far) ranked.push({ meshes: [add(far.shape, far.material, true)], from: MELT[0], to: Infinity })
    const cast = far && shaded(far.cast, room)
    if (cast) scene.add(cast.mesh)
    return { ranked, cast }
  })
  const helms = DESIGNS.map((design) => new THREE.Matrix4().setPosition(modelled(design).helm))
  return (rolling: Rolling[], x: number, z: number) => {
    eye.value.set(x, z)
    const seated = rolling.filter(({ away }) => away < STAGES[1]).map(({ design, matrix, who }) => ({ who, police: design === POLICE, at: matrix.clone().multiply(helms[design]) }))
    civil(seated.filter((one) => !one.police))
    police(seated.filter((one) => one.police))
    ranks.forEach(({ ranked, cast }, design) => {
      const all = rolling.filter((car) => car.design === design)
      if (cast) {
        const near = all.filter(({ away }) => away < CAST)
        near.forEach(({ matrix }, i) => cast.mesh.setMatrixAt(i, matrix))
        cast.hold(near.length)
      }
      for (const { meshes, from, to } of ranked) {
        const mine = all.filter(({ away }) => away >= from && away < to)
        for (const mesh of meshes) {
          mesh.count = mine.length
          mesh.visible = mine.length > 0
          if (!mine.length) continue
          const [spun, marks] = ['spun', 'mark'].map((name) => mesh.geometry.getAttribute(name) as THREE.InstancedBufferAttribute | undefined)
          mine.forEach((car, i) => {
            mesh.setMatrixAt(i, car.matrix)
            spun?.setXY(i, (car.far / DESIGNS[design].wheel) % (Math.PI * 2), 0)
            marks!.setXY(i, markOf(car.who), car.hurt)
            if (mesh.instanceColor) mesh.setColorAt(i, coated(car.color, color))
          })
          mesh.instanceMatrix.needsUpdate = marks!.needsUpdate = true
          if (spun) spun.needsUpdate = true
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        }
      }
    })
  }
}

export function addCars(scene: THREE.Object3D, spots: Spot[], ground: Ground) {
  const dummy = new THREE.Object3D()
  dummy.rotation.order = 'YXZ'
  const color = new THREE.Color()
  const cars: Parked[] = []
  const herds: Herd[] = []
  let from = 0
  for (const design of DESIGNS) {
    const mine = spots.filter(({ pick }) => {
      const kind = (pick * 7919) % 1
      return kind >= from && kind < from + design.share
    })
    from += design.share
    if (!mine.length) continue
    const { levels, paint, glass, trim, under, far: solid } = modelled(design)
    const plain = speck(design)
    const least = dot(design)
    for (const far of [plain, least]) filled(filled(far.trim, 'uv', [0.6, 0.1]), 'hub', [0])
    filled(plain.glass, 'color', [0.008, 0.011, 0.01, 0.75])
    const [long, reach] = [design.keys[design.keys.length - 1][0] - design.keys[0][0], design.axles[1]]
    const places = new Float32Array(mine.length * 2)
    const matrices = new Float32Array(mine.length * 16)
    const colors = new Float32Array(mine.length * 3)
    const marks = new Float32Array(mine.length * 2)
    mine.forEach(({ x, z, angle, pick }, i) => {
      const ahead = ground.at(x + Math.sin(angle) * reach, z + Math.cos(angle) * reach)
      const behind = ground.at(x - Math.sin(angle) * reach, z - Math.cos(angle) * reach)
      dummy.position.set(x, (ahead + behind) / 2 + 0.11, z)
      const [left, right] = [1, -1].map((side) => ground.at(x + Math.cos(angle) * side * design.half, z - Math.sin(angle) * side * design.half))
      dummy.rotation.set(-Math.atan2(ahead - behind, reach * 2), angle, Math.atan2(left - right, design.half * 2))
      dummy.updateMatrix()
      dummy.matrix.toArray(matrices, i * 16)
      const coat = PAINTS[Math.floor(pick * 997) % PAINTS.length]
      coated(coat, color).toArray(colors, i * 3)
      places.set([x, z], i * 2)
      const mark = (pick * 6131.7) % 1
      marks[i * 2] = mark
      const corner = (s: number, t: number): Point => [
        x + (Math.sin(angle) * s * long) / 2 + Math.cos(angle) * t * design.half,
        z + (Math.cos(angle) * s * long) / 2 - Math.sin(angle) * t * design.half,
      ]
      cars.push({ x, z, angle, design: DESIGNS.indexOf(design), color: coat, mark, long, half: design.half, points: [corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1)], hide: () => herd.hide(i), harm: (stage) => {
        marks[i * 2 + 1] = stage
        herd.refresh()
      } })
    })
    const herd = solid
      ? new Herd(
          scene,
          places,
          [
            ...([['paint', paint], ['glass', glass], ['trim', trim]] as const).map(([part, material]) => ({ prime: levels[0][part], near: levels[1][part], material, matrices, marks, colors: part === 'paint' ? colors : undefined })),
            { prime: under!, near: under!, material: (dark ??= shadow()), matrices, flat: true },
            { far: solid.shape, distant: whole(plain), dot: whole({ ...least, glass: null }), material: solid.material, matrices, colors, marks },
          ],
          CLEARLY,
          SECTOR,
          SOLID,
          CLEAR,
          FINE,
          solid.cast,
          PACE,
          BLEND,
        )
      : new Herd(
          scene,
          places,
          [
            { near: levels[0].paint, far: levels[1].paint, distant: plain.paint, dot: least.paint, material: paint, matrices, colors },
            { near: levels[0].glass, far: levels[1].glass, distant: plain.glass, material: glass, matrices },
            { near: levels[0].trim, far: levels[1].trim, distant: plain.trim, dot: least.trim, material: trim, matrices },
          ],
          NEAR,
          SECTOR,
          CAST,
          CLEAR,
        )
    herds.push(herd)
  }
  const update = (x: number, z: number) => {
    eye.value.set(x, z)
    for (const herd of herds) herd.update(x, z)
  }
  return { cars, update }
}

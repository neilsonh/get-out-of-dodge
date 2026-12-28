import * as THREE from 'three'
import { Herd } from './herd'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fittings, lacquer, pane as window, shade, shadow } from './garage/coats'
import { casting } from './garage/forge'
import type { Level } from './garage/forging'
import type { Ground, Point } from './town'

type Key = [z: number, half: number, bottom: number, belt: number, roof: number]
export interface Parked {
  x: number
  z: number
  angle: number
  design: number
  color: string
  long: number
  half: number
  points: Point[]
  hide?: () => void
}

interface Spot {
  x: number
  z: number
  angle: number
  pick: number
}

export const PAINTS = ['#e4e4e0', '#dcdcd8', '#c4c6c6', '#a9adb0', '#8e9396', '#70767a', '#4b5054', '#2b2d30', '#17181a', '#141517', '#101113', '#6e1a1d', '#7c1f1f', '#1d3050', '#2f4257', '#22384a', '#7d7563', '#34413a', '#a39c8b', '#3c5a6e']
const RING = 11
const STEP = 0.06
const ROUGH = 0.24
const BLOCKY = 0.5
const NEAR = 40
const CLOSE = 12
const STAGES = [14, 38]
const ROLLING = 32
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
const NAMES = ['sedan', 'suv', 'pickup', 'hatch', 'van', 'boxy', 'police']
export const BAR = [0.33, -0.2] as const
const UNDER = 0.06

interface Design {
  share: number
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
    share: 0.27,
    half: 0.91,
    keys: [[-2.38, 0.62, 0.5, 0.82, 0.82], [-2.3, 0.84, 0.34, 0.95, 0.95], [-1.7, 0.9, 0.22, 1.0, 1.0], [-1.45, 0.9, 0.2, 1.0, 1.02], [-0.75, 0.91, 0.2, 0.98, 1.42], [-0.1, 0.91, 0.2, 0.96, 1.46], [0.45, 0.91, 0.2, 0.95, 1.42], [1.15, 0.9, 0.2, 0.93, 0.95], [1.9, 0.88, 0.22, 0.86, 0.86], [2.3, 0.82, 0.32, 0.78, 0.78], [2.4, 0.6, 0.46, 0.66, 0.66]],
    pillars: [-1.02, -0.12, 0.62],
    axles: [-1.4, 1.42],
    wheel: 0.33,
    doors: [-0.98, -0.1, 0.78],
  },
  {
    share: 0.25,
    half: 0.94,
    keys: [[-2.32, 0.7, 0.56, 1.0, 1.0], [-2.26, 0.88, 0.4, 1.1, 1.1], [-2.18, 0.92, 0.3, 1.1, 1.34], [-1.9, 0.94, 0.28, 1.08, 1.66], [-0.4, 0.94, 0.28, 1.06, 1.7], [0.4, 0.94, 0.28, 1.05, 1.66], [1.1, 0.93, 0.28, 1.04, 1.07], [1.8, 0.91, 0.3, 1.0, 1.0], [2.24, 0.85, 0.38, 0.94, 0.94], [2.34, 0.64, 0.52, 0.8, 0.8]],
    pillars: [-1.66, -0.9, -0.05, 0.6],
    axles: [-1.42, 1.44],
    wheel: 0.37,
    doors: [-0.94, -0.03, 0.82],
  },
  {
    share: 0.16,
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
    half: 0.87,
    keys: [[-2.02, 0.64, 0.5, 0.9, 0.9], [-1.96, 0.82, 0.34, 1.0, 1.0], [-1.9, 0.86, 0.24, 1.0, 1.2], [-1.55, 0.87, 0.22, 0.99, 1.46], [-0.3, 0.87, 0.2, 0.97, 1.5], [0.4, 0.87, 0.2, 0.96, 1.46], [1.05, 0.86, 0.2, 0.94, 0.97], [1.62, 0.84, 0.22, 0.88, 0.88], [1.98, 0.78, 0.32, 0.8, 0.8], [2.06, 0.58, 0.46, 0.68, 0.68]],
    pillars: [-1.4, -0.2, 0.55],
    axles: [-1.24, 1.26],
    wheel: 0.32,
    doors: [-0.18, 0.74],
  },
  {
    share: 0.09,
    half: 0.98,
    keys: [[-2.52, 0.74, 0.5, 1.02, 1.02], [-2.46, 0.92, 0.36, 1.08, 1.12], [-2.38, 0.96, 0.26, 1.08, 1.5], [-2.2, 0.98, 0.24, 1.07, 1.74], [-0.6, 0.98, 0.24, 1.04, 1.79], [0.5, 0.98, 0.24, 1.03, 1.72], [1.55, 0.96, 0.24, 1.02, 1.05], [2.05, 0.93, 0.26, 0.94, 0.94], [2.42, 0.86, 0.34, 0.84, 0.84], [2.52, 0.64, 0.48, 0.72, 0.72]],
    pillars: [-2.02, -1.1, 0.02, 0.92],
    axles: [-1.52, 1.54],
    wheel: 0.35,
    doors: [-1.12, 0.04, 1.06],
  },
  {
    share: 0.09,
    half: 0.93,
    keys: [[-2.16, 0.86, 0.6, 1.14, 1.14], [-2.12, 0.91, 0.46, 1.16, 1.3], [-2.08, 0.93, 0.4, 1.16, 1.78], [-1.9, 0.93, 0.38, 1.15, 1.84], [-0.2, 0.93, 0.38, 1.14, 1.86], [0.5, 0.93, 0.38, 1.14, 1.84], [0.86, 0.93, 0.38, 1.13, 1.17], [1.5, 0.92, 0.4, 1.12, 1.12], [2.06, 0.9, 0.46, 1.08, 1.08], [2.14, 0.8, 0.58, 1.0, 1.0]],
    pillars: [-1.88, -1.0, -0.08, 0.62],
    axles: [-1.34, 1.38],
    wheel: 0.41,
    doors: [-1.0, -0.06, 0.74],
  },
]

export const POLICE = DESIGNS.push({ ...DESIGNS[1], share: 0 }) - 1
const LETTERS = ['1110111010001110111011100', '1010101010000100100010000', '1110101010000100100011000', '1000101010000100100010000', '1000111011101110111011100']

export const DESIGNED = DESIGNS.map(({ keys, half }) => ({ long: keys[keys.length - 1][0] - keys[0][0], half, tail: keys[1][3] - 0.19, nose: keys[keys.length - 2][3] - 0.17, bar: Math.max(...keys.map((key) => key[4])) + 0.13 }))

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
}

const PARTS = ['paint', 'glass', 'trim'] as const
const models = new Map<Design, Model>()
let [clear, dark]: [THREE.Material | null, THREE.Material | null] = [null, null]

function filled(geometry: THREE.BufferGeometry, name: string, values: number[]) {
  if (!geometry.getAttribute(name)) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * values.length).map((_, i) => values[i % values.length]), values.length))
  return geometry
}

function modelled(design: Design): Model {
  const known = models.get(design)
  if (known) return known
  const made = casting(NAMES[DESIGNS.indexOf(design)])
  const model = made ? { levels: made.levels, stages: STAGES, paint: lacquer(made.carved, made.coat), glass: (clear ??= window()), trim: fittings(made.hub), under: shade(design.keys[design.keys.length - 1][0] - design.keys[0][0], design.half) } : plain(design)
  models.set(design, model)
  return model
}

function plain(design: Design): Model {
  const { paint, glass, trim } = materials()
  const levels = [true, false].map((close) => {
    const parts = build(design, close)
    return { ...parts, trim: rolling(parts.trim, design, parts.rolls) }
  })
  return { levels, stages: [ROLLING], paint, glass, trim: spinning(trim, design.wheel), under: null }
}

export type Steered = THREE.Group & { roll: (far: number, turn: number) => void }

export function carBody(design: number, color: string) {
  const shape = DESIGNS[design] ?? DESIGNS[0]
  const model = modelled(shape)
  const body = new THREE.Group() as Steered
  const spun = new THREE.InstancedBufferAttribute(new Float32Array(2), 2)
  for (const part of PARTS) {
    const mesh = new THREE.InstancedMesh(part === 'trim' ? turning(model.levels[0].trim, spun) : model.levels[0][part], model[part], 1)
    mesh.setMatrixAt(0, new THREE.Matrix4())
    if (part === 'paint') mesh.setColorAt(0, new THREE.Color(color))
    mesh.castShadow = mesh.receiveShadow = true
    body.add(mesh)
  }
  if (model.under) body.add(new THREE.Mesh(model.under, (dark ??= shadow())))
  body.roll = (far, turn) => {
    spun.setXY(0, (far / shape.wheel) % (Math.PI * 2), turn)
    spun.needsUpdate = true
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
}

function turning(trim: THREE.BufferGeometry, spun: THREE.InstancedBufferAttribute) {
  const geometry = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(trim.attributes)) geometry.setAttribute(name, attribute)
  geometry.setIndex(trim.index)
  geometry.setAttribute('spun', spun)
  return geometry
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

const SKINS = ['#d9a683', '#c58d68', '#8a5b3f', '#e3b797', '#6b4631', '#b98260']
const SHIRTS = ['#39485c', '#7a2f2a', '#c9c4b6', '#4f5f49', '#23262b', '#8d7748', '#5b7f92', '#a4a6a6']

function driver() {
  const smooth = (geometry: THREE.BufferGeometry, color: string) => tinted(geometry, color)
  const arm = (side: number) => smooth(new THREE.CapsuleGeometry(0.048, 0.4, 3, 8).rotateX(1.28).translate(side * 0.19, -0.02, 0.24), '#ffffff')
  return {
    skin: mergeGeometries([
      smooth(new THREE.SphereGeometry(0.1, 16, 12).scale(0.86, 1.18, 1).translate(0, 0.36, 0.02), '#ffffff'),
      smooth(new THREE.CylinderGeometry(0.05, 0.058, 0.12, 10).translate(0, 0.22, 0), '#ffffff'),
      smooth(new THREE.SphereGeometry(0.108, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(0.9, 1.1, 1.04).rotateX(-0.42).translate(0, 0.375, 0.005), '#2a1d14'),
      ...[-1, 1].map((side) => smooth(new THREE.SphereGeometry(0.05, 8, 6).translate(side * 0.17, 0.05, 0.46), '#ffffff')),
    ]),
    shirt: mergeGeometries([smooth(new THREE.CapsuleGeometry(0.15, 0.32, 4, 14).scale(1.28, 1, 0.82).translate(0, -0.06, 0), '#ffffff'), arm(1), arm(-1)]),
  }
}

function seat(design: Design) {
  const open = design.keys.filter((key) => key[4] - key[3] > 0.14)
  const middle = open[Math.floor(open.length / 2)]
  return new THREE.Vector3(design.half * 0.4, Math.min(middle[3] + 0.02, middle[4] - 0.53), design.pillars[design.pillars.length - 1] - 0.6)
}

export function addConvoy(scene: THREE.Scene, room = 32) {
  const color = new THREE.Color()
  const seats = DESIGNS.map(seat)
  const { skin, shirt } = driver()
  const drivers = [skin, shirt].map((geometry) => {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), room)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3)
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  })
  const ranks = DESIGNS.map((design) => {
    const { levels, stages, under, ...skin } = modelled(design)
    return levels.map((level, i) => {
      const meshes = [...PARTS.map((part) => {
        const geometry = part === 'trim' ? turning(level.trim, new THREE.InstancedBufferAttribute(new Float32Array(room * 2), 2)) : level[part]
        const mesh = new THREE.InstancedMesh(geometry, skin[part], room)
        if (part === 'paint') mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3)
        mesh.castShadow = mesh.receiveShadow = true
        return mesh
      }), ...(under ? [new THREE.InstancedMesh(under, (dark ??= shadow()), room)] : [])]
      for (const mesh of meshes) {
        mesh.frustumCulled = false
        mesh.visible = false
        scene.add(mesh)
      }
      return { meshes, from: stages[i - 1] ?? 0, to: stages[i] ?? Infinity }
    })
  })
  return (rolling: Rolling[]) => {
    const seated = new THREE.Matrix4()
    rolling.forEach(({ design, matrix, who }, i) => {
      seated.copy(matrix).multiply(new THREE.Matrix4().setPosition(seats[design]))
      drivers.forEach((mesh, part) => {
        const tones = part ? SHIRTS : SKINS
        mesh.setMatrixAt(i, seated)
        mesh.setColorAt(i, color.set(part && design === POLICE ? '#1b2334' : tones[who % tones.length]))
      })
    })
    for (const mesh of drivers) {
      mesh.count = rolling.length
      mesh.visible = rolling.length > 0
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true
    }
    ranks.forEach((ranked, design) =>
      ranked.forEach(({ meshes, from, to }) => {
        const mine = rolling.filter((car) => car.design === design && car.away >= from && car.away < to)
        for (const mesh of meshes) {
          mesh.count = mine.length
          mesh.visible = mine.length > 0
          if (!mine.length) continue
          const spun = mesh.geometry.getAttribute('spun') as THREE.InstancedBufferAttribute | undefined
          mine.forEach((car, i) => {
            mesh.setMatrixAt(i, car.matrix)
            spun?.setXY(i, (car.far / DESIGNS[design].wheel) % (Math.PI * 2), 0)
            if (mesh.instanceColor) mesh.setColorAt(i, color.set(car.color))
          })
          mesh.instanceMatrix.needsUpdate = true
          if (spun) spun.needsUpdate = true
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        }
      }),
    )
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
    const { levels, paint, glass, trim, under } = modelled(design)
    const plain = speck(design)
    const least = dot(design)
    for (const far of [plain, least]) filled(filled(far.trim, 'uv', [0.6, 0.1]), 'hub', [0])
    filled(plain.glass, 'color', [0.008, 0.011, 0.01, 0.75])
    const [near, far] = levels.slice(-2)
    const first = levels.length > 2 ? levels[0] : undefined
    const [long, reach] = [design.keys[design.keys.length - 1][0] - design.keys[0][0], design.axles[1]]
    const places = new Float32Array(mine.length * 2)
    const matrices = new Float32Array(mine.length * 16)
    const colors = new Float32Array(mine.length * 3)
    mine.forEach(({ x, z, angle, pick }, i) => {
      const ahead = ground.at(x + Math.sin(angle) * reach, z + Math.cos(angle) * reach)
      const behind = ground.at(x - Math.sin(angle) * reach, z - Math.cos(angle) * reach)
      dummy.position.set(x, (ahead + behind) / 2 + 0.11, z)
      const [left, right] = [1, -1].map((side) => ground.at(x + Math.cos(angle) * side * design.half, z - Math.sin(angle) * side * design.half))
      dummy.rotation.set(-Math.atan2(ahead - behind, reach * 2), angle, Math.atan2(left - right, design.half * 2))
      dummy.updateMatrix()
      dummy.matrix.toArray(matrices, i * 16)
      const coat = PAINTS[Math.floor(pick * 997) % PAINTS.length]
      color.set(coat).toArray(colors, i * 3)
      places.set([x, z], i * 2)
      const corner = (s: number, t: number): Point => [
        x + (Math.sin(angle) * s * long) / 2 + Math.cos(angle) * t * design.half,
        z + (Math.cos(angle) * s * long) / 2 - Math.sin(angle) * t * design.half,
      ]
      cars.push({ x, z, angle, design: DESIGNS.indexOf(design), color: coat, long, half: design.half, points: [corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1)], hide: () => herd.hide(i) })
    })
    const herd = new Herd(
        scene,
        places,
        [
          { prime: first?.paint, near: near.paint, far: far.paint, distant: plain.paint, dot: least.paint, material: paint, matrices, colors },
          { prime: first?.glass, near: near.glass, far: far.glass, distant: plain.glass, material: glass, matrices },
          { prime: first?.trim, near: near.trim, far: far.trim, distant: plain.trim, dot: least.trim, material: trim, matrices },
          ...(under ? [{ prime: under, near: under, far: under, material: (dark ??= shadow()), matrices, flat: true }] : []),
        ],
        NEAR,
        SECTOR,
        CAST,
        CLEAR,
        first ? CLOSE : 0,
      )
    herds.push(herd)
  }
  const update = (x: number, z: number) => {
    for (const herd of herds) herd.update(x, z)
  }
  return { cars, update }
}

import { pick, roll } from './houses.ts'
import type { Bay, Building, Front, Point } from './town'

const WALLS = ['#a5604a', '#b98a63', '#d9cbb0', '#c7b79a', '#dcd8cc', '#a9afa6', '#e4ddcf']
const COVERS = ['#4f6b5a', '#6d3a3a', '#4a5a70', '#8a7a62', '#5c5a57', '#2f4a3c', '#3a3f47']
const PAINTS = ['#5a4a3e', '#3f4a4a', '#d8d0c0', '#6a3a30', '#26332c', '#22303f', '#1f2122', '#8d9092', '#7a5a3a', '#4d5b48', '#ece6d8']
const BASES = ['#6b6259', '#8a5442', '#4a4c4d', '#a79c88', '#2f3536']
const FASCIAS = ['#ddd3c2', '#2a2c2d', '#5b3a2c', '#34473d', '#2b3a4c', '#7d2f28']
const TRIMS = ['#ddd3c2', '#ddd3c2', '#c9c2b2', '#8b8478', '#5f4f42', '#3d4442']
const KINDS: Bay['cover'][] = ['awning', 'metal', 'flat', null]

function guessBay(seed: number, before: string | null): Bay {
  const paints = PAINTS.filter((paint) => paint !== before)
  const low = roll(seed, 53) < 0.35
  return {
    share: 0.85 + roll(seed, 50) * 0.3,
    cover: pick(KINDS, seed, 51),
    color: pick(COVERS, seed, 52),
    stripe: null,
    front: pick(paints, seed, 54),
    ...(roll(seed, 55) < 0.45 ? { fascia: pick(FASCIAS, seed, 56) } : {}),
    ...(roll(seed, 57) < 0.5 ? { base: pick(BASES, seed, 58) } : {}),
    sill: low ? 0.22 : 0.45 + roll(seed, 59) * 0.3,
    door: pick([0.16, 0.5, 0.5, 0.84], seed, 60),
    transom: roll(seed, 61) < 0.65,
    pane: pick([1.1, 1.5, 1.5, 2.2], seed, 62),
  }
}

export function usual(outline: Point[]) {
  const ups = outline.map(([, up]) => up).sort((a, b) => a - b)
  return ups[Math.floor(ups.length / 2)]
}

export function lowest(outline: Point[], from: number, to: number) {
  let least = Infinity
  outline.slice(1).forEach(([b, next], i) => {
    const [a, high] = outline[i]
    if (b < from || a > to) return
    const rise = (u: number) => high + (b - a < 0.01 ? 0 : ((next - high) * (u - a)) / (b - a))
    least = Math.min(least, rise(Math.max(a, from)), rise(Math.min(b, to)))
  })
  return least
}

export interface Blank {
  from: number
  to: number
}

export function blanks([from, to]: readonly [number, number], length: number, least = 3): Blank[] {
  return [
    { from: 0, to: from },
    { from: to, to: length },
  ].filter((part) => part.to - part.from >= least)
}

export function guessFront(building: Building, edge: number, color: string | undefined, name: string | null, high = building.height): Front {
  const { seed } = building
  const a = building.points[edge]
  const b = building.points[(edge + 1) % building.points.length]
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const shops = Math.max(1, Math.round(length / 9))
  const bays: Bay[] = []
  for (let i = 0; i < shops; i++) bays.push(guessBay(seed * 31 + edge * 7 + i, bays.at(-1)?.front ?? null))
  const brick = seed % 5 < 3
  return {
    id: building.id,
    edge,
    wall: color ?? pick(WALLS, seed, 63),
    material: brick ? 'brick' : 'stucco',
    trim: pick(TRIMS, seed, 64),
    top: (['flat', 'flat', 'step', 'arch'] as const)[seed % 4],
    cornice: seed % 3 > 0,
    upper: high > 6 ? Array(Math.max(2, Math.round(length / (2.3 + roll(seed, 65) * 0.9)))).fill(brick && roll(seed, 66) < 0.35 ? 'arch' : 'rect') : [],
    bays,
    signs: name ? [{ text: name, ink: '#f1e6cf', board: '#3a322c', at: 0.5, place: 'wall', width: Math.min(0.6, 3.6 / length) }] : [],
  }
}

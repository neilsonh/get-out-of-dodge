import type { Beat, Job, Plan, Spot } from './reload'
import type { Heavy } from './oddments'

export type OddFeed = 'span' | 'quiver' | 'cord' | 'fuel' | 'nails'
type Row<T> = [share: number, value: T][]
type Moves = { left?: Row<Spot>; right?: Row<Spot>; travel?: Row<number>; beats: Row<Beat> }

export const CORD = 1.3

const RELOADS: Record<OddFeed, Moves> = {
  span: {
    right: [[0, 'home'], [0.13, 'pull'], [0.17, 'pull'], [0.42, 'back'], [0.46, 'back'], [0.6, 'pouch'], [0.65, 'pouch'], [0.81, 'pulled'], [0.89, 'mag'], [0.92, 'mag'], [1, 'home']],
    travel: [[0, 0], [0.17, 0], [0.42, 1]],
    beats: [[0.15, 'open'], [0.42, 'catch'], [0.62, 'round'], [0.89, 'in']],
  },
  quiver: {
    right: [[0, 'home'], [0.36, 'pouch'], [0.46, 'pouch'], [0.86, 'home']],
    beats: [[0.42, 'round'], [0.88, 'in']],
  },
  cord: {
    right: [[0, 'home'], [0.2, 'pull'], [0.26, 'pull'], [0.4, 'back'], [0.52, 'pull'], [0.55, 'pull'], [0.69, 'back'], [0.73, 'back'], [1, 'home']],
    travel: [[0, 0], [0.26, 0], [0.4, 1], [0.52, 0], [0.55, 0], [0.69, 1], [0.73, 1], [0.8, 0]],
    beats: [[0.28, 'tug'], [0.57, 'tug'], [0.68, 'start']],
  },
  fuel: {
    right: [[0, 'home'], [0.14, 'pouch'], [0.19, 'pouch'], [0.32, 'port'], [0.38, 'pressed'], [0.56, 'pressed'], [0.62, 'port'], [0.7, 'pouch'], [0.72, 'pouch'], [0.8, 'pull'], [0.82, 'pull'], [0.88, 'back'], [0.9, 'back'], [1, 'home']],
    travel: [[0, 0], [0.82, 0], [0.88, 1], [0.9, 1], [0.94, 0]],
    beats: [[0.02, 'stop'], [0.16, 'round'], [0.38, 'pour'], [0.71, 'in'], [0.83, 'tug'], [0.88, 'start']],
  },
  nails: {
    left: [[0, 'home'], [0.14, 'pull'], [0.16, 'pull'], [0.25, 'back'], [0.27, 'back'], [0.4, 'pouch'], [0.45, 'pouch'], [0.6, 'pulled'], [0.71, 'mag'], [0.74, 'mag'], [0.8, 'back'], [0.88, 'pull'], [1, 'home']],
    travel: [[0, 0], [0.16, 0], [0.25, 1], [0.81, 1], [0.88, 0]],
    beats: [[0.23, 'open'], [0.42, 'fresh'], [0.71, 'in'], [0.875, 'close']],
  },
}

export const isOddFeed = (feed: Job['feed']): feed is OddFeed => feed in RELOADS

export function reloading(feed: OddFeed, time: number): Plan {
  const { left = [[0, 'home']], right = [[0, 'home']], travel = [[0, 0]], beats } = RELOADS[feed]
  const timed = <T>(row: Row<T>) => row.map(([share, value]): [number, T] => [share * time, value])
  return { long: time, left: timed(left), right: timed(right), travel: timed(travel), lid: [[0, 0]], beats: timed(beats) }
}

export type Way = [ahead: number, left: number, up: number]
export interface Key {
  at: number
  body: Way
  eye: Way
  blade: Way
  edge: Way
  ease?: 'in' | 'out'
}

const mirrored = ({ body, eye, blade, edge, ...rest }: Key): Key => ({ ...rest, body: flipped(body), eye: flipped(eye), blade: flipped(blade), edge: flipped(edge) })
const flipped = ([ahead, left, up]: Way): Way => [ahead, -left, up]

export const GUARD: Record<Heavy, Key> = {
  sword: { at: 0, body: [0.36, -0.04, -0.34], eye: [0.42, -0.1, -0.27], blade: [0.35, 0.28, 0.9], edge: [1, 0, -0.35] },
  golf: { at: 0, body: [0.34, -0.1, -0.34], eye: [0.42, -0.15, -0.29], blade: [0.42, 0.4, 0.8], edge: [1, 0, -0.4] },
  guitar: { at: 0, body: [0.34, -0.1, -0.36], eye: [0.42, -0.16, -0.32], blade: [0.42, 0.42, 0.8], edge: [1, 0, -0.4] },
}
export const TROT: Pick<Key, 'body' | 'eye' | 'blade'> = { body: [0.24, -0.1, -0.4], eye: [0.36, -0.14, -0.36], blade: [0.1, 0.75, 0.65] }

const slash: Key[] = [
  { at: 0.22, body: [0.26, -0.24, -0.1], eye: [0.36, -0.24, -0.1], blade: [-0.25, -0.6, 0.76], edge: [0.8, 0.3, 0.5], ease: 'out' },
  { at: 0.4, body: [0.52, -0.02, -0.2], eye: [0.56, -0.03, -0.17], blade: [0.97, -0.1, 0.12], edge: [0.1, 0.95, -0.3], ease: 'in' },
  { at: 0.58, body: [0.36, 0.24, -0.36], eye: [0.42, 0.22, -0.27], blade: [0.25, 0.92, -0.28], edge: [-0.8, 0.3, -0.4], ease: 'out' },
  { at: 0.72, body: [0.3, 0.22, -0.38], eye: [0.38, 0.2, -0.3], blade: [0.05, 0.96, -0.1], edge: [-0.7, 0.1, -0.6] },
]

const guarded = (melee: Heavy, keys: Key[]): Key[] => [GUARD[melee], ...keys, { ...GUARD[melee], at: 1 }]

export const SWINGS: Record<Heavy, Key[][]> = {
  sword: [guarded('sword', slash), guarded('sword', slash.map(mirrored))],
  golf: [guarded('golf', [
    { at: 0.14, body: [0.36, -0.1, -0.42], eye: [0.44, -0.12, -0.3], blade: [0.62, -0.3, -0.72], edge: [0.6, 0.6, 0.3] },
    { at: 0.26, body: [0.22, -0.3, -0.24], eye: [0.36, -0.3, -0.2], blade: [-0.2, -0.95, 0.2], edge: [0.8, -0.2, 0.5] },
    { at: 0.4, body: [0.12, -0.26, 0.04], eye: [0.32, -0.28, -0.04], blade: [-0.45, -0.1, 0.88], edge: [0.7, 0.5, 0.4], ease: 'out' },
    { at: 0.46, body: [0.26, -0.22, -0.22], eye: [0.42, -0.22, -0.2], blade: [0.05, -0.92, -0.38], edge: [0.9, 0, -0.3], ease: 'in' },
    { at: 0.51, body: [0.44, -0.02, -0.38], eye: [0.54, -0.05, -0.24], blade: [0.82, -0.1, -0.56], edge: [0.5, 0.75, 0.6] },
    { at: 0.58, body: [0.48, 0.18, -0.14], eye: [0.54, 0.14, -0.14], blade: [0.62, 0.7, 0.35], edge: [-0.5, 0.2, 0.85] },
    { at: 0.72, body: [0.26, 0.24, 0.02], eye: [0.38, 0.22, -0.05], blade: [-0.3, 0.75, 0.58], edge: [-0.75, 0.1, -0.6], ease: 'out' },
    { at: 0.82, body: [0.26, 0.22, -0.02], eye: [0.38, 0.2, -0.08], blade: [-0.2, 0.78, 0.58], edge: [-0.7, 0.1, -0.6] },
  ])],
  guitar: [guarded('guitar', [
    { at: 0.18, body: [0.3, -0.1, -0.08], eye: [0.38, -0.1, -0.1], blade: [0.1, -0.1, 0.99], edge: [1, 0, 0] },
    { at: 0.38, body: [0.2, -0.06, 0.2], eye: [0.36, -0.06, 0.06], blade: [-0.62, -0.1, 0.78], edge: [0.8, 0, 0.6], ease: 'out' },
    { at: 0.49, body: [0.5, -0.02, -0.12], eye: [0.54, -0.03, -0.14], blade: [0.98, 0.02, 0.12], edge: [0.1, 0, -1], ease: 'in' },
    { at: 0.56, body: [0.48, 0, -0.36], eye: [0.54, -0.02, -0.28], blade: [0.8, 0.08, -0.6], edge: [-0.6, 0, -0.8], ease: 'out' },
    { at: 0.7, body: [0.46, 0, -0.38], eye: [0.52, -0.02, -0.3], blade: [0.76, 0.1, -0.64], edge: [-0.6, 0, -0.8] },
  ])],
}

const EASE = { in: (share: number) => share * share, out: (share: number) => 1 - (1 - share) ** 2, both: (share: number) => share * share * (3 - 2 * share) }

export function swung(keys: Key[], share: number): Omit<Key, 'at' | 'ease'> {
  const next = Math.max(1, Math.min(keys.length - 1, keys.findIndex(({ at }) => at >= share)))
  const [from, to] = [keys[next - 1], keys[next]]
  const part = EASE[to.ease ?? 'both'](Math.max(0, Math.min(1, (share - from.at) / (to.at - from.at))))
  const mix = (key: 'body' | 'eye' | 'blade' | 'edge') => from[key].map((value, axis) => value + (to[key][axis] - value) * part) as Way
  return { body: mix('body'), eye: mix('eye'), blade: mix('blade'), edge: mix('edge') }
}

export const ARCHER = {
  low: { body: [0.42, 0.06, -0.34] as Way, eye: [0.5, 0.02, -0.25] as Way, cant: 0.75, nock: 0.06 },
  drawn: { body: [0.62, -0.02, 0.02] as Way, eye: [0.6, -0.055, -0.075] as Way, cant: 0.22, nock: 1 },
}

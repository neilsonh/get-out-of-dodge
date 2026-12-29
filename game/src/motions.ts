import type { Beat, Job, Plan, Spot } from './reload'
import type { Heavy, Odd } from './oddments'

export type OddFeed = 'span' | 'quiver' | 'cord' | 'fuel' | 'nails'
type Row<T> = [share: number, value: T][]
type Moves = { left?: Row<Spot>; right?: Row<Spot>; travel?: Row<number>; beats: Row<Beat> }

export const CORD = 1.3

const RELOADS: Record<OddFeed, Moves> = {
  span: {
    travel: [[0, 0], [0.29, 0], [0.41, 0.42], [0.45, 0.44], [0.58, 1]],
    beats: [[0.27, 'open'], [0.44, 'lift'], [0.575, 'catch'], [0.73, 'fresh'], [0.93, 'in']],
  },
  quiver: {
    right: [[0, 'home'], [0.28, 'pouch'], [0.34, 'pouch'], [0.86, 'home']],
    beats: [[0.32, 'round'], [0.88, 'in']],
  },
  cord: {
    travel: [[0, 0], [0.26, 0], [0.4, 1], [0.52, 0], [0.55, 0], [0.69, 1], [0.74, 1], [0.84, 0]],
    beats: [[0.28, 'tug'], [0.57, 'tug'], [0.68, 'start']],
  },
  fuel: {
    travel: [[0, 0], [0.82, 0], [0.88, 1], [0.905, 1], [0.95, 0]],
    beats: [[0.02, 'stop'], [0.16, 'round'], [0.38, 'pour'], [0.71, 'in'], [0.83, 'tug'], [0.88, 'start']],
  },
  nails: {
    beats: [[0.18, 'out'], [0.375, 'fresh'], [0.72, 'in'], [0.86, 'close']],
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
  still?: boolean
  met?: boolean
}
export type Stroke = Pick<Key, 'body' | 'eye' | 'blade' | 'edge'>
const PARTS = ['body', 'eye', 'blade', 'edge'] as const

const flipped = ([ahead, left, up]: Way): Way => [ahead, -left, up]
const mirrored = <T extends Omit<Key, 'edge'>>({ body, eye, blade, ...rest }: T) => ({ ...rest, body: flipped(body), eye: flipped(eye), blade: flipped(blade) })

export const GUARD: Record<Heavy, Stroke> = {
  sword: { body: [0.36, -0.05, -0.3], eye: [0.5, -0.1, -0.19], blade: [0.42, 0.2, 0.88], edge: [1, 0.1, -0.45] },
  golf: { body: [0.34, -0.1, -0.32], eye: [0.5, -0.15, -0.2], blade: [0.4, 0.26, 0.88], edge: [-0.7, -0.65, 0.5] },
  guitar: { body: [0.34, -0.1, -0.3], eye: [0.5, -0.14, -0.2], blade: [0.35, 0.34, 0.87], edge: [0.9, -0.3, -0.35] },
}
export const TROT: Record<Heavy, Stroke> = {
  sword: { body: [0.24, -0.12, -0.36], eye: [0.44, -0.17, -0.24], blade: [0.18, 0.72, 0.67], edge: [0.9, -0.3, 0.1] },
  golf: { body: [0.24, -0.12, -0.36], eye: [0.44, -0.17, -0.23], blade: [0.12, 0.62, 0.77], edge: [-0.6, -0.7, 0.5] },
  guitar: { body: [0.24, -0.12, -0.34], eye: [0.44, -0.17, -0.23], blade: [0.16, 0.6, 0.78], edge: [0.9, -0.3, 0] },
}

const slash: Omit<Key, 'edge'>[] = [
  { at: 0.2, body: [0.2, -0.22, 0.02], eye: [0.42, -0.2, 0.02], blade: [-0.3, -0.42, 0.86], still: true },
  { at: 0.33, body: [0.36, -0.14, 0.02], eye: [0.5, -0.12, 0.02], blade: [0.5, -0.42, 0.76] },
  { at: 0.404, body: [0.5, 0, -0.12], eye: [0.58, 0, -0.08], blade: [0.98, 0.1, 0.1], met: true },
  { at: 0.48, body: [0.44, 0.14, -0.26], eye: [0.55, 0.13, -0.17], blade: [0.7, 0.66, -0.26] },
  { at: 0.58, body: [0.36, 0.22, -0.32], eye: [0.49, 0.19, -0.2], blade: [0.3, 0.92, -0.24] },
  { at: 0.72, body: [0.33, 0.21, -0.33], eye: [0.48, 0.18, -0.21], blade: [0.3, 0.94, -0.12], still: true },
  { at: 0.88, body: [0.35, 0.06, -0.32], eye: [0.49, 0.03, -0.2], blade: [0.42, 0.68, 0.6] },
]

const cross = ([a, b, c]: Way, [x, y, z]: Way): Way => [b * z - c * y, c * x - a * z, a * y - b * x]
const dot = (a: Way, b: Way) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (way: Way) => way.map((value) => value / (Math.hypot(...way) || 1)) as Way

function carried(edge: Way, from: Way, to: Way): Way {
  const [a, b] = [unit(from), unit(to)]
  const axis = cross(a, b)
  const [turn, share] = [cross(axis, edge), dot(axis, edge) / (1 + dot(a, b))]
  return unit(edge.map((value, i) => value * dot(a, b) + turn[i] + axis[i] * share) as Way)
}

function rolled(edge: Way, blade: Way, angle: number): Way {
  const side = cross(unit(blade), edge)
  return edge.map((value, i) => value * Math.cos(angle) + side[i] * Math.sin(angle)) as Way
}

function edged(met: Way, keys: Omit<Key, 'edge'>[], guard: Stroke): Way[] {
  const edges = [unit(met)]
  for (let i = 1; i < keys.length; i++) edges[i] = carried(edges[i - 1], keys[i - 1].blade, keys[i].blade)
  const last = carried(edges[keys.length - 1], keys[keys.length - 1].blade, guard.blade)
  const [up, goal] = [unit(guard.blade), guard.edge]
  const flat = unit(goal.map((value, i) => value - up[i] * dot(goal, up)) as Way)
  const turn = Math.atan2(dot(cross(last, flat), up), dot(last, flat))
  const far = Math.abs((keys[0].at > keys[keys.length - 1].at ? 0 : 1) - keys[0].at)
  return edges.map((edge, i) => rolled(edge, keys[i].blade, turn * (Math.abs(keys[i].at - keys[0].at) / far) ** 2))
}

function guarded(melee: Heavy, met: Way, keys: Omit<Key, 'edge'>[]): Key[] {
  const hit = keys.findIndex(({ met }) => met)
  const guard = GUARD[melee]
  const edges = [...edged(met, keys.slice(0, hit + 1).reverse(), guard).reverse(), ...edged(met, keys.slice(hit), guard).slice(1)]
  return [{ ...guard, at: 0 }, ...keys.map((key, i) => ({ ...key, edge: edges[i] })), { ...guard, at: 1 }]
}

export const SWINGS: Record<Heavy, Key[][]> = {
  sword: [guarded('sword', [0, 0.7, -0.7], slash), guarded('sword', [0, -0.7, -0.7], slash.map(mirrored))],
  golf: [guarded('golf', [0.24, 0, 0.95], [
    { at: 0.13, body: [0.38, -0.05, -0.4], eye: [0.5, -0.09, -0.21], blade: [0.95, 0.14, -0.2], still: true },
    { at: 0.22, body: [0.34, -0.2, -0.3], eye: [0.5, -0.19, -0.18], blade: [0.6, -0.78, -0.12] },
    { at: 0.3, body: [0.26, -0.28, -0.08], eye: [0.48, -0.25, -0.02], blade: [0.12, -0.72, 0.68] },
    { at: 0.385, body: [0.18, -0.24, 0.1], eye: [0.5, -0.21, 0.03], blade: [-0.45, 0.06, 0.89], still: true },
    { at: 0.445, body: [0.28, -0.24, -0.08], eye: [0.48, -0.22, -0.02], blade: [0.02, -0.68, 0.73] },
    { at: 0.485, body: [0.38, -0.14, -0.3], eye: [0.53, -0.13, -0.16], blade: [0.68, -0.67, -0.24] },
    { at: 0.515, body: [0.46, -0.02, -0.36], eye: [0.56, -0.02, -0.21], blade: [0.99, 0.05, -0.07], met: true },
    { at: 0.56, body: [0.48, 0.12, -0.22], eye: [0.58, 0.08, -0.15], blade: [0.78, 0.62, 0.06] },
    { at: 0.63, body: [0.38, 0.22, 0], eye: [0.58, 0.1, -0.07], blade: [0.2, 0.62, 0.76] },
    { at: 0.72, body: [0.26, 0.22, 0.1], eye: [0.57, 0.09, -0.05], blade: [-0.4, 0.1, 0.91] },
    { at: 0.82, body: [0.25, 0.2, 0.08], eye: [0.56, 0.07, -0.06], blade: [-0.42, 0.02, 0.9], still: true },
    { at: 0.91, body: [0.3, 0.04, -0.14], eye: [0.52, -0.03, -0.12], blade: [0.02, 0.2, 0.98] },
  ])],
  guitar: [guarded('guitar', [0.1, 0, -1], [
    { at: 0.1, body: [0.36, -0.08, -0.32], eye: [0.51, -0.1, -0.21], blade: [0.55, 0.22, 0.8] },
    { at: 0.24, body: [0.28, -0.05, 0.04], eye: [0.52, -0.06, -0.03], blade: [0.1, 0.04, 0.99] },
    { at: 0.38, body: [0.2, -0.03, 0.24], eye: [0.5, -0.03, 0.05], blade: [-0.6, -0.04, 0.8], still: true },
    { at: 0.44, body: [0.34, -0.03, 0.14], eye: [0.53, -0.03, 0.03], blade: [0.35, -0.02, 0.94] },
    { at: 0.486, body: [0.5, -0.02, -0.1], eye: [0.56, -0.02, -0.08], blade: [0.99, 0, 0.1], met: true },
    { at: 0.525, body: [0.5, -0.01, -0.3], eye: [0.57, -0.02, -0.19], blade: [0.93, 0.02, -0.37], still: true },
    { at: 0.585, body: [0.46, -0.01, -0.2], eye: [0.54, -0.02, -0.13], blade: [0.93, 0.05, 0.36], still: true },
    { at: 0.65, body: [0.47, -0.01, -0.28], eye: [0.55, -0.03, -0.18], blade: [0.97, 0.06, -0.12], still: true },
    { at: 0.7, body: [0.46, -0.02, -0.26], eye: [0.54, -0.04, -0.17], blade: [0.98, 0.07, 0.03] },
    { at: 0.77, body: [0.44, -0.03, -0.28], eye: [0.53, -0.05, -0.18], blade: [0.97, 0.1, 0.05], still: true },
  ])],
}

const lined = (share: number, [before, from, to, after]: [Key | undefined, Key, Key, Key | undefined], part: (typeof PARTS)[number]) => {
  const long = to.at - from.at
  const t = Math.max(0, Math.min(1, (share - from.at) / long))
  const slope = (key: Key, a: Key | undefined, b: Key | undefined, axis: number) => (key.still || !a || !b ? 0 : ((b[part][axis] - a[part][axis]) / (b.at - a.at)) * long)
  return from[part].map((value, axis) => {
    const [out, into] = [slope(from, before, to, axis), slope(to, from, after, axis)]
    return value * (1 + 2 * t) * (1 - t) ** 2 + to[part][axis] * t * t * (3 - 2 * t) + out * t * (1 - t) ** 2 - into * t * t * (1 - t)
  }) as Way
}

export function swung(keys: Key[], share: number): Stroke {
  const next = Math.max(1, Math.min(keys.length - 1, keys.findIndex(({ at }) => at >= share)))
  const near: [Key | undefined, Key, Key, Key | undefined] = [keys[next - 2], keys[next - 1], keys[next], keys[next + 1]]
  return { body: lined(share, near, 'body'), eye: lined(share, near, 'eye'), blade: lined(share, near, 'blade'), edge: lined(share, near, 'edge') }
}

export const blended = (from: Stroke, to: Stroke, share: number) => Object.fromEntries(PARTS.map((part) => [part, from[part].map((value, axis) => value + (to[part][axis] - value) * share)])) as unknown as Stroke
export const listed = (stroke: Stroke) => PARTS.flatMap((part) => stroke[part])
export const parted = (values: number[]) => Object.fromEntries(PARTS.map((part, i) => [part, values.slice(i * 3, i * 3 + 3)])) as unknown as Stroke

export const ARCHER = {
  low: { body: [0.42, 0.06, -0.34] as Way, eye: [0.52, 0.03, -0.2] as Way, cant: 0.75 },
  run: { body: [0.3, 0.1, -0.42] as Way, eye: [0.46, 0.12, -0.24] as Way, cant: 0.35 },
  drawn: { body: [0.62, -0.02, 0.02] as Way, eye: [0.6, -0.1, -0.1] as Way, cant: 0.22 },
  cheek: { body: [-0.02, 0.05, 0.16] as Way, eye: [-0.06, -0.12, -0.05] as Way },
  rest: { body: [0.26, 0.02, -0.26] as Way, eye: [0.34, -0.2, -0.25] as Way },
  quiver: { body: [-0.08, -0.02, 0.18] as Way, eye: [-0.02, -0.26, 0] as Way },
  arc: { body: [0.12, -0.12, 0.06] as Way, eye: [0.12, -0.1, 0.02] as Way },
}

export type Stop = 'home' | 'pouch' | 'tool' | 'bolt' | 'over' | 'cord' | 'pour' | 'mouth' | 'strip' | 'slid'
export type Tool = Exclude<Odd, 'bow'>
export type Feat = Exclude<OddFeed, 'quiver'>

export const HELD: Record<Tool, Record<'low' | 'ready' | 'aim' | 'run', Stroke>> = {
  crossbow: {
    low: { body: [0.12, -0.16, -0.22], eye: [0.2, -0.1, -0.15], blade: [0.85, 0.3, -0.42], edge: [0.4, 0.1, 0.9] },
    ready: { body: [0.24, -0.15, -0.03], eye: [0.2, -0.1, -0.15], blade: [1, 0.045, 0.02], edge: [0, 0.06, 1] },
    aim: { body: [0.24, -0.13, 0.05], eye: [0.27, 0, -0.069], blade: [1, 0, 0], edge: [0, 0, 1] },
    run: { body: [0.22, -0.08, -0.26], eye: [0.24, -0.11, -0.25], blade: [0.62, 0.72, 0.06], edge: [-0.1, -0.1, 0.98] },
  },
  nailgun: {
    low: { body: [0.3, -0.06, -0.28], eye: [0.36, -0.12, -0.15], blade: [0.8, 0.12, -0.55], edge: [0.55, 0, 0.8] },
    ready: { body: [0.42, -0.08, -0.06], eye: [0.37, -0.12, -0.15], blade: [1, 0.05, 0.02], edge: [0, 0.1, 1] },
    aim: { body: [0.46, -0.06, 0.04], eye: [0.42, 0, -0.082], blade: [1, 0, 0], edge: [0, 0, 1] },
    run: { body: [0.24, -0.08, -0.26], eye: [0.36, -0.14, -0.2], blade: [0.6, 0.62, 0.35], edge: [-0.4, -0.2, 0.9] },
  },
  chainsaw: {
    low: { body: [0.14, -0.2, -0.42], eye: [0.24, -0.22, -0.32], blade: [0.86, 0.36, 0.16], edge: [-0.14, -0.3, 0.94] },
    ready: { body: [0.16, -0.18, -0.36], eye: [0.24, -0.22, -0.32], blade: [0.86, 0.36, 0.18], edge: [-0.14, -0.3, 0.94] },
    aim: { body: [0.2, -0.16, -0.32], eye: [0.27, -0.19, -0.3], blade: [0.92, 0.26, 0.17], edge: [-0.14, -0.25, 0.95] },
    run: { body: [0.12, -0.16, -0.42], eye: [0.22, -0.2, -0.36], blade: [0.6, 0.74, 0.1], edge: [-0.1, -0.1, 0.98] },
  },
}
export const LUNGE: Stroke = { body: [0.36, -0.12, -0.24], eye: [0.36, -0.17, -0.27], blade: [0.95, 0.2, 0.05], edge: [-0.05, -0.35, 0.93] }

interface Work {
  left?: [share: number, stop: Stop][]
  right?: [share: number, stop: Stop][]
  keys: Omit<Key, 'met'>[]
}

export const WORK: Record<Feat, Work> = {
  span: {
    right: [[0, 'home'], [0.09, 'pouch'], [0.12, 'pouch'], [0.25, 'tool'], [0.6, 'tool'], [0.7, 'pouch'], [0.74, 'pouch'], [0.86, 'over'], [0.93, 'bolt'], [0.95, 'bolt'], [1, 'home']],
    keys: [
      { at: 0.16, body: [0.16, -0.1, -0.26], eye: [0.19, -0.07, -0.19], blade: [0.9, 0.2, -0.3], edge: [0.3, 0.12, 0.94] },
      { at: 0.28, body: [0.17, -0.09, -0.27], eye: [0.19, -0.07, -0.19], blade: [0.9, 0.2, -0.32], edge: [0.32, 0.12, 0.94], still: true },
      { at: 0.42, body: [0.22, -0.08, -0.32], eye: [0.27, -0.06, -0.21], blade: [0.9, 0.19, -0.34], edge: [0.35, 0.05, 0.93], still: true },
      { at: 0.46, body: [0.21, -0.08, -0.31], eye: [0.26, -0.06, -0.205], blade: [0.9, 0.19, -0.33], edge: [0.35, 0.07, 0.93], still: true },
      { at: 0.58, body: [0.27, -0.07, -0.36], eye: [0.34, -0.05, -0.235], blade: [0.91, 0.18, -0.32], edge: [0.34, 0.02, 0.94], still: true },
      { at: 0.7, body: [0.22, -0.1, -0.24], eye: [0.27, -0.08, -0.19], blade: [0.95, 0.24, -0.16], edge: [0.13, 0.16, 0.97] },
      { at: 0.93, body: [0.22, -0.11, -0.2], eye: [0.27, -0.08, -0.18], blade: [0.95, 0.24, -0.12], edge: [0.1, 0.18, 0.97] },
    ],
  },
  cord: {
    right: [[0, 'home'], [0.18, 'cord'], [0.74, 'cord'], [1, 'home']],
    keys: [
      { at: 0.2, body: [0.24, -0.02, -0.4], eye: [0.36, -0.06, -0.25], blade: [0.92, 0.26, -0.04], edge: [0.02, -0.34, 0.94], still: true },
      { at: 0.39, body: [0.27, 0.02, -0.46], eye: [0.4, -0.02, -0.3], blade: [0.93, 0.16, -0.18], edge: [0.12, -0.32, 0.94] },
      { at: 0.53, body: [0.24, -0.02, -0.4], eye: [0.36, -0.06, -0.25], blade: [0.92, 0.26, -0.04], edge: [0.02, -0.34, 0.94], still: true },
      { at: 0.68, body: [0.28, 0.03, -0.48], eye: [0.41, 0, -0.32], blade: [0.93, 0.14, -0.24], edge: [0.16, -0.3, 0.94] },
      { at: 0.76, body: [0.25, -0.04, -0.41], eye: [0.35, -0.08, -0.27], blade: [0.92, 0.28, 0.04], edge: [-0.04, -0.33, 0.94] },
    ],
  },
  fuel: {
    right: [[0, 'home'], [0.12, 'pouch'], [0.17, 'pouch'], [0.3, 'mouth'], [0.37, 'pour'], [0.56, 'pour'], [0.62, 'mouth'], [0.7, 'pouch'], [0.72, 'pouch'], [0.8, 'cord'], [0.905, 'cord'], [1, 'home']],
    keys: [
      { at: 0.2, body: [0.24, 0, -0.35], eye: [0.38, 0.01, -0.235], blade: [0.88, 0.42, 0.06], edge: [0, 0.12, 0.98], still: true },
      { at: 0.31, body: [0.24, 0, -0.355], eye: [0.38, 0.01, -0.242], blade: [0.88, 0.42, 0.03], edge: [0.02, 0.15, 0.98] },
      { at: 0.43, body: [0.24, -0.005, -0.365], eye: [0.38, 0.005, -0.25], blade: [0.89, 0.4, -0.05], edge: [0.06, 0.22, 0.97] },
      { at: 0.5, body: [0.24, 0.005, -0.36], eye: [0.38, 0.015, -0.243], blade: [0.88, 0.42, 0.02], edge: [0.02, 0.14, 0.98] },
      { at: 0.58, body: [0.24, 0, -0.365], eye: [0.38, 0.01, -0.248], blade: [0.89, 0.4, -0.03], edge: [0.04, 0.18, 0.97] },
      { at: 0.81, body: [0.24, -0.02, -0.4], eye: [0.36, -0.06, -0.25], blade: [0.92, 0.26, -0.04], edge: [0.02, -0.34, 0.94], still: true },
      { at: 0.88, body: [0.28, 0.03, -0.48], eye: [0.41, 0, -0.32], blade: [0.93, 0.14, -0.24], edge: [0.16, -0.3, 0.94] },
      { at: 0.93, body: [0.24, -0.06, -0.41], eye: [0.33, -0.1, -0.28], blade: [0.91, 0.3, 0.06], edge: [-0.06, -0.33, 0.94] },
    ],
  },
  nails: {
    left: [[0, 'home'], [0.14, 'strip'], [0.18, 'strip'], [0.29, 'slid'], [0.36, 'pouch'], [0.39, 'pouch'], [0.58, 'slid'], [0.72, 'strip'], [0.86, 'strip'], [1, 'home']],
    keys: [
      { at: 0.16, body: [0.38, -0.12, -0.12], eye: [0.42, -0.05, -0.05], blade: [0.55, -0.74, 0.34], edge: [-0.2, 0.25, 0.94], still: true },
      { at: 0.24, body: [0.37, -0.12, -0.1], eye: [0.42, -0.05, -0.035], blade: [0.53, -0.74, 0.38], edge: [-0.22, 0.27, 0.93], still: true },
      { at: 0.4, body: [0.38, -0.13, -0.13], eye: [0.42, -0.06, -0.062], blade: [0.62, -0.68, 0.28], edge: [-0.12, 0.3, 0.94] },
      { at: 0.66, body: [0.38, -0.12, -0.12], eye: [0.42, -0.05, -0.05], blade: [0.56, -0.73, 0.32], edge: [-0.18, 0.25, 0.95], still: true },
      { at: 0.73, body: [0.37, -0.12, -0.08], eye: [0.42, -0.05, -0.02], blade: [0.52, -0.73, 0.42], edge: [-0.26, 0.27, 0.92] },
      { at: 0.82, body: [0.38, -0.12, -0.11], eye: [0.42, -0.05, -0.05], blade: [0.58, -0.7, 0.3], edge: [-0.18, 0.25, 0.95], still: true },
    ],
  },
}

export function worked(feed: Feat, share: number, rest: Stroke) {
  const { left = [[0, 'home']], right = [[0, 'home']], keys } = WORK[feed]
  return { stroke: swung([{ ...rest, at: 0, still: true }, ...keys, { ...rest, at: 1, still: true }], share), L: left, R: right }
}

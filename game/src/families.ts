import type { Handled, Manner, Placing, Sway } from './handling.ts'
import type { Beat, Spot } from './reload.ts'

type Keys<T> = readonly (readonly [at: number, value: T])[]
interface Swap { left: Keys<Spot>; beats: Keys<Beat>; slide?: Keys<number>; lean?: Keys<number>; moves: readonly Sway[]; kicks: readonly Sway[] }
interface Release extends Partial<Swap> { right?: Keys<Spot>; travel?: Keys<number>; moves: readonly Sway[]; kicks: readonly Sway[] }
interface Shape { pace?: number; side?: number; lift?: number; push?: number; tip?: number; yaw?: number; roll?: number }

const DROPS = {
  left: [[0.05, 'home'], [0.27, 'pouch'], [0.32, 'pouch'], [0.67, 'pulled'], [0.76, 'pulled'], [0.95, 'mag']],
  beats: [[0.2, 'out'], [0.32, 'drop'], [0.33, 'fresh'], [1, 'in']],
  slide: [[0.2, 0], [0.32, 1]],
} as const
const PULLS = {
  left: [[0.03, 'home'], [0.19, 'mag'], [0.24, 'mag'], [0.37, 'pulled'], [0.5, 'pouch'], [0.65, 'pulled'], [0.75, 'pulled'], [0.95, 'mag']],
  beats: [[0.23, 'out'], [0.37, 'drop'], [0.49, 'fresh'], [1, 'in']],
} as const
const ROCKS = (lean: number) => ({
  left: [[0.03, 'home'], [0.15, 'mag'], [0.19, 'mag'], [0.3, 'mag'], [0.38, 'pulled'], [0.49, 'pouch'], [0.64, 'pulled'], [0.73, 'pulled'], [0.86, 'mag']],
  beats: [[0.19, 'out'], [0.38, 'drop'], [0.48, 'fresh'], [1, 'in']],
  lean: [[0.19, 0], [0.3, lean], [0.88, lean], [0.98, 0]],
} as const)

export const SWAPS = {
  rifle: {
    ...DROPS,
    moves: [[0, 0, 0, 0, 0, 0, 0], [0.19, -0.01, 0.012, 0, 0.1, -0.06, 0.36], [0.32, -0.016, 0.032, 0, 0.17, -0.04, 0.24], [0.54, -0.03, 0.022, -0.012, 0.1, 0.05, 0.02], [0.76, -0.04, 0.03, 0, 0.14, -0.02, 0.36], [0.92, -0.036, 0.013, 0.004, 0.055, -0.02, 0.29]],
    kicks: [[0.31, 0, 0.007, 0, 0.02, 0, -0.06], [0.97, 0.002, 0.025, 0, 0.075, 0.01, -0.1]],
  },
  behind: {
    ...DROPS,
    moves: [[0, 0, 0, 0, 0, 0, 0], [0.2, -0.03, 0.04, 0.03, 0.2, -0.1, 0.4], [0.33, -0.04, 0.066, 0.04, 0.3, -0.08, 0.28], [0.55, -0.05, 0.05, 0.03, 0.22, 0.04, 0.12], [0.76, -0.056, 0.064, 0.044, 0.28, -0.08, 0.42], [0.92, -0.05, 0.046, 0.04, 0.2, -0.08, 0.34]],
    kicks: [[0.31, 0, 0.007, 0, 0.03, 0, -0.06], [0.97, 0.002, 0.028, 0, -0.06, 0.01, -0.1]],
  },
  pistol: {
    ...DROPS,
    moves: [[0, 0, 0, 0, 0, 0, 0], [0.18, -0.02, 0.014, 0, 0.14, 0.055, 0.13], [0.32, -0.032, 0.031, 0, 0.23, 0.09, -0.06], [0.54, -0.048, 0.02, -0.02, 0.09, 0.02, -0.23], [0.765, -0.05, 0.03, -0.01, 0.2, 0.06, 0.12], [0.91, -0.048, 0.015, 0, 0.12, 0.06, 0.1]],
    kicks: [[0.31, 0, 0.006, 0, 0.04, 0, -0.05], [0.965, 0, 0.027, 0, 0.125, 0, -0.06]],
  },
  heel: {
    ...PULLS,
    moves: [[0, 0, 0, 0, 0, 0, 0], [0.19, -0.03, 0.026, 0, 0.24, 0.04, 0.14], [0.3, -0.036, 0.022, 0, 0.16, 0.04, 0.2], [0.42, -0.042, 0.04, 0, 0.28, 0.08, 0.02], [0.58, -0.05, 0.026, -0.02, 0.14, 0.04, -0.18], [0.77, -0.05, 0.036, -0.01, 0.24, 0.05, 0.14], [0.92, -0.048, 0.02, 0, 0.16, 0.05, 0.12]],
    kicks: [[0.25, 0, -0.012, 0, -0.08, 0, 0.04], [0.4, 0, 0.012, 0, 0.06, 0, -0.05], [0.965, 0, 0.026, 0, 0.11, 0, -0.06]],
  },
  hauled: {
    ...PULLS,
    moves: [[0, 0, 0, 0, 0, 0, 0], [0.18, -0.01, 0.014, 0, 0.08, 0, 0.32], [0.28, -0.016, 0.006, 0, 0.03, 0, 0.36], [0.42, -0.024, 0.034, 0, 0.17, 0.05, 0.14], [0.6, -0.036, 0.02, -0.018, 0.07, 0.09, -0.06], [0.77, -0.038, 0.03, 0, 0.13, -0.02, 0.32], [0.92, -0.034, 0.014, 0, 0.05, -0.01, 0.26]],
    kicks: [[0.25, 0, -0.014, 0, -0.05, 0, 0.05], [0.4, 0, 0.012, 0, 0.04, 0, -0.06], [0.97, 0.002, 0.025, 0, 0.075, 0.01, -0.1]],
  },
  aside: {
    ...PULLS,
    moves: [[0, 0, 0, 0, 0, 0, 0], [0.18, 0.02, 0.004, 0, 0, -0.06, -0.5], [0.28, 0.034, 0, 0, -0.02, -0.02, -0.42], [0.42, 0.014, 0.016, 0, 0.02, -0.14, -0.3], [0.6, 0.01, 0.012, -0.016, 0, -0.16, -0.2], [0.77, 0.02, 0.012, 0, 0.02, -0.08, -0.46], [0.92, 0.03, 0.006, 0, 0, -0.04, -0.5]],
    kicks: [[0.25, -0.016, 0, 0, 0, -0.06, 0.08], [0.4, 0.012, 0.004, 0, 0.02, 0.05, -0.08], [0.97, 0.026, 0.006, 0, 0.02, 0.08, -0.1]],
  },
  topped: {
    ...PULLS,
    moves: [[0, 0, 0, 0, 0, 0, 0], [0.18, -0.05, -0.02, 0.1, 0.02, 0.04, 0.16], [0.28, -0.054, -0.01, 0.1, 0.1, 0.05, 0.12], [0.42, -0.06, -0.034, 0.11, -0.02, 0.02, 0.24], [0.6, -0.066, -0.03, 0.11, 0.02, 0.06, 0.32], [0.77, -0.064, -0.036, 0.13, -0.03, 0.03, 0.18], [0.92, -0.06, -0.026, 0.13, 0.03, 0.03, 0.14]],
    kicks: [[0.25, 0, 0.012, 0, 0.05, 0, -0.04], [0.4, 0, -0.01, 0, -0.04, 0, 0.04], [0.97, 0, -0.024, 0, -0.07, 0, 0.06]],
  },
  rocked: {
    ...ROCKS(-0.62),
    moves: [[0, 0, 0, 0, 0, 0, 0], [0.15, 0, 0.01, 0, 0.02, 0.02, 0.2], [0.28, -0.012, 0.02, 0.014, 0.15, -0.055, 0.35], [0.41, -0.02, 0.035, 0, 0.21, 0.05, 0.09], [0.59, -0.036, 0.02, -0.02, 0.08, 0.1, -0.09], [0.78, -0.036, 0.03, 0, 0.12, -0.03, 0.3], [0.88, -0.032, 0.02, 0.012, 0.16, -0.04, 0.34], [0.98, -0.026, 0.02, -0.01, 0.02, 0.01, 0.14]],
    kicks: [[0.215, 0, -0.01, 0.006, -0.05, 0, 0.04], [0.385, 0, 0.01, 0, 0.03, 0, -0.06], [0.87, 0, 0.01, -0.006, 0.05, 0, 0], [0.97, 0, 0.018, -0.012, -0.08, 0.02, -0.1]],
  },
} as const satisfies Record<string, Swap>

export const TAPED: Swap = {
  left: [[0.277, 'mag'], [0.356, 'mag'], [0.535, 'pulled'], [0.832, 'pulled'], [1, 'mag']],
  beats: [[0.356, 'out'], [0.554, 'turn'], [1, 'in']],
  moves: [[0, 0, 0, 0, 0, 0, 0], [0.28, -0.01, 0.012, 0, 0.05, -0.02, 0.3], [0.4, -0.014, 0.004, 0, 0.02, -0.02, 0.34], [0.55, -0.026, 0.034, 0, 0.14, 0.04, 0.16], [0.7, -0.034, 0.024, -0.008, 0.09, 0.05, 0.1], [0.85, -0.036, 0.03, 0, 0.12, -0.02, 0.32], [0.95, -0.034, 0.014, 0, 0.05, -0.02, 0.26]],
  kicks: [[0.37, 0, -0.012, 0, -0.045, 0, 0.05], [0.55, 0, 0.012, 0, 0.04, 0, -0.07], [0.98, 0.002, 0.025, 0, 0.075, 0.01, -0.1]],
}

export const RELEASES = {
  settled: {
    left: [[0.24, 'mag'], [0.88, 'home']],
    moves: [[0.1, -0.028, 0.018, 0, 0.07, 0, 0.12], [0.35, -0.016, 0.006, 0, 0, 0.02, 0.05], [0.72, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.2, 0, -0.012, 0, -0.045, 0, 0.05]],
  },
  tapped: {
    left: [[0.06, 'mag'], [0.2, 'tapped'], [0.34, 'mag'], [0.42, 'mag'], [0.9, 'home']],
    moves: [[0.1, -0.034, 0.028, 0, 0.12, 0, 0.16], [0.34, -0.03, 0.022, 0, 0.08, 0.02, 0.1], [0.78, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.33, 0, 0.018, 0, 0.06, 0.02, 0.05]],
  },
  slapped: {
    left: [[0.04, 'mag'], [0.27, 'poised'], [0.38, 'slap'], [0.49, 'slap'], [0.89, 'home']],
    beats: [[0.405, 'close']],
    moves: [[0.1, -0.04, 0.03, 0, 0.06, 0.06, 0.1], [0.34, -0.05, 0.026, 0, 0.03, -0.05, 0.12], [0.53, -0.02, 0.01, 0, 0, 0.02, 0.06], [0.83, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.405, 0.016, 0.004, -0.01, 0.02, 0.07, -0.12]],
  },
  thumbed: {
    left: [[0.04, 'mag'], [0.27, 'poised'], [0.4, 'slap'], [0.54, 'slap'], [0.84, 'home']],
    beats: [[0.43, 'close']],
    travel: [[0, 1], [0.43, 1], [0.49, 0]],
    moves: [[0.1, -0.044, 0.02, 0, 0.06, 0.05, 0.06], [0.38, -0.05, -0.085, 0.01, -0.08, -0.04, -0.16], [0.56, -0.03, -0.05, 0, -0.03, 0, -0.06], [0.84, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.44, 0, -0.006, 0.018, -0.1, 0, 0.05]],
  },
  slid: {
    left: [[0.03, 'mag'], [0.35, 'back'], [0.485, 'back'], [0.9, 'home']],
    beats: [[0.474, 'close']],
    travel: [[0, 1], [0.474, 1], [0.54, 0]],
    moves: [[0.07, -0.05, 0.02, -0.02, 0, -0.04, -0.1], [0.35, -0.056, -0.075, -0.01, -0.08, -0.06, -0.2], [0.465, -0.054, -0.07, 0.03, -0.06, -0.05, -0.18], [0.62, -0.03, 0.01, 0, 0, 0, -0.02], [0.87, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.49, 0, -0.006, 0.02, -0.11, 0, 0.06]],
  },
  knob: {
    left: [[0.04, 'mag'], [0.333, 'pull'], [0.375, 'pull'], [0.51, 'back'], [0.55, 'back'], [0.625, 'pull'], [0.94, 'home']],
    beats: [[0.49, 'open'], [0.615, 'close']],
    travel: [[0.375, 0], [0.51, 1], [0.557, 1], [0.615, 0]],
    moves: [[0.125, -0.04, 0, 0, -0.02, 0, -0.1], [0.35, -0.066, -0.1, 0.01, -0.12, 0, -0.3], [0.625, -0.062, -0.094, 0.01, -0.1, 0, -0.26], [0.9, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.49, 0, 0.006, -0.024, 0.07, 0, 0], [0.615, 0, 0, 0.018, -0.06, 0, 0.04]],
  },
  drawn: {
    left: [[0.04, 'mag'], [0.32, 'pull'], [0.37, 'pull'], [0.51, 'back'], [0.55, 'back'], [0.625, 'pull'], [0.94, 'home']],
    beats: [[0.49, 'open'], [0.615, 'close']],
    travel: [[0.37, 0], [0.51, 1], [0.557, 1], [0.615, 0]],
    moves: [[0.12, -0.04, 0.02, 0, 0.03, 0.02, 0.12], [0.35, -0.05, -0.09, 0.01, -0.1, 0, -0.2], [0.63, -0.046, -0.085, 0.01, -0.08, 0, -0.16], [0.9, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.49, 0, 0.004, -0.024, 0.04, 0.02, 0.05], [0.615, 0, 0, 0.02, -0.05, 0, -0.06]],
  },
  lifted: {
    left: [[0.04, 'mag'], [0.17, 'poised'], [0.34, 'pull'], [0.37, 'pull'], [0.51, 'back'], [0.55, 'back'], [0.625, 'pull'], [0.94, 'home']],
    beats: [[0.49, 'open'], [0.615, 'close']],
    travel: [[0.37, 0], [0.51, 1], [0.557, 1], [0.615, 0]],
    moves: [[0.12, -0.04, 0.02, 0, 0.03, 0.02, 0.12], [0.35, -0.046, 0.014, 0.01, 0, -0.04, 0.26], [0.63, -0.042, 0.012, 0.01, 0, -0.03, 0.22], [0.9, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.49, 0, 0.004, -0.024, 0.04, 0.02, 0.05], [0.615, 0, 0, 0.02, -0.05, 0, -0.06]],
  },
  freed: {
    left: [[0.04, 'mag'], [0.38, 'back'], [0.53, 'back'], [0.62, 'pull'], [0.93, 'home']],
    beats: [[0.52, 'close']],
    travel: [[0, 1], [0.52, 1], [0.585, 0]],
    moves: [[0.12, -0.04, 0.02, 0, 0.03, 0.02, 0.12], [0.38, -0.05, -0.09, 0.01, -0.1, 0, -0.2], [0.51, -0.05, -0.088, -0.012, -0.08, 0, -0.18], [0.68, -0.03, 0.01, 0, 0, 0, 0.14], [0.92, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.52, 0, 0, 0.026, -0.07, 0, -0.08]],
  },
  right: {
    left: [[0.02, 'mag'], [0.24, 'home']],
    right: [[0, 'home'], [0.31, 'pull'], [0.42, 'pull'], [0.58, 'back'], [0.635, 'back'], [0.73, 'pull'], [0.97, 'home']],
    beats: [[0.57, 'open'], [0.7, 'close']],
    travel: [[0.43, 0], [0.595, 1], [0.65, 1], [0.71, 0]],
    moves: [[0.03, -0.03, 0.02, -0.01, 0.02, 0.01, 0.1], [0.32, -0.05, 0.004, -0.02, -0.02, 0.03, -0.85], [0.73, -0.05, 0.004, -0.01, -0.03, 0.03, -0.8], [0.95, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.57, 0, 0.004, -0.022, 0.05, 0.02, 0], [0.7, 0, 0, 0.024, -0.06, 0, 0.05]],
  },
  near: {
    left: [[0.02, 'mag'], [0.24, 'home']],
    right: [[0, 'home'], [0.31, 'pull'], [0.42, 'pull'], [0.58, 'back'], [0.635, 'back'], [0.73, 'pull'], [0.97, 'home']],
    beats: [[0.57, 'open'], [0.7, 'close']],
    travel: [[0.43, 0], [0.595, 1], [0.65, 1], [0.71, 0]],
    moves: [[0.03, -0.03, 0.02, 0, 0.02, 0.01, 0.06], [0.32, -0.06, -0.01, 0.06, 0, 0.02, -0.66], [0.73, -0.06, -0.01, 0.07, 0, 0.02, -0.62], [0.95, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.57, 0, 0.004, -0.02, 0.05, 0.02, 0], [0.7, 0, 0, 0.022, -0.06, 0, 0.05]],
  },
  scoped: {
    left: [[0.02, 'mag'], [0.24, 'home']],
    right: [[0, 'home'], [0.31, 'pull'], [0.42, 'pull'], [0.58, 'back'], [0.635, 'back'], [0.73, 'pull'], [0.97, 'home']],
    beats: [[0.57, 'open'], [0.7, 'close']],
    travel: [[0.43, 0], [0.595, 1], [0.65, 1], [0.71, 0]],
    moves: [[0.03, -0.03, 0.02, 0, 0.02, 0.01, 0.06], [0.32, -0.17, 0.01, 0.03, 0.02, 0.28, -0.3], [0.73, -0.17, 0.01, 0.04, 0.02, 0.28, -0.28], [0.95, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.57, 0, 0.004, -0.03, 0.05, 0.02, 0], [0.7, 0, 0, 0.034, -0.07, 0, 0.05]],
  },
  rightfreed: {
    left: [[0.02, 'mag'], [0.24, 'home']],
    right: [[0, 'home'], [0.36, 'back'], [0.56, 'back'], [0.64, 'pull'], [0.95, 'home']],
    beats: [[0.55, 'close']],
    travel: [[0, 1], [0.55, 1], [0.61, 0]],
    moves: [[0.03, -0.03, 0.02, -0.01, 0.02, 0.01, 0.1], [0.34, -0.15, 0.01, 0.03, 0.02, 0.26, -0.3], [0.54, -0.15, 0.012, 0.014, 0.05, 0.27, -0.34], [0.68, -0.1, 0.01, 0.02, 0, 0.16, -0.2], [0.95, 0, 0, 0, 0, 0, 0]],
    kicks: [[0.55, 0, 0, 0.028, -0.07, 0, 0.06]],
  },
} as const satisfies Record<string, Release>

const shaped = (rows: readonly Sway[], { side = 1, lift = 1, push = 1, tip = 1, yaw = 1, roll = 1 }: Shape) => {
  const by = [side, lift, push, tip, yaw, roll]
  return rows.map(([at, ...values]) => [at, ...values.map((value, i) => value * by[i])] as unknown as Sway)
}
const keyed = <K extends readonly [number, ...unknown[]]>(keys: readonly K[] = [], when: (at: number) => number) => keys.map(([at, ...rest]) => [when(at), ...rest] as unknown as K)

export function joined(swap: Swap, release: Release, seat: number, pace = 1): Handled {
  const early = (at: number) => at ** pace * seat
  const late = (at: number) => seat + at * (1 - seat)
  return {
    left: [...keyed(swap.left, early), ...keyed(release.left, late)],
    right: release.right && keyed(release.right, late),
    beats: [...keyed(swap.beats, early), ...keyed(release.beats, late)],
    travel: release.travel && keyed(release.travel, late),
    slide: swap.slide && keyed(swap.slide, early),
    lean: swap.lean && keyed(swap.lean, early),
    moves: [...keyed(swap.moves, early), ...keyed(release.moves, late)],
    kicks: [...keyed(swap.kicks, early), ...keyed(release.kicks, late)],
  }
}

export function taped({ left, right, beats, travel, moves, kicks }: Handled, seat: number): Handled {
  const [from] = beats.find(([, beat]) => beat === 'in')!
  const after = <K extends readonly [number, ...unknown[]]>(keys?: readonly K[]) => keyed(keys?.filter(([at]) => at > from), (at) => (at - from) / (1 - from))
  const release: Release = { left: after(left), right: right && [[0, 'home'], ...after(right)], beats: after(beats), travel: travel && [[0, travel[0][1]], ...after(travel)], moves: after(moves), kicks: after(kicks) }
  return joined(TAPED, release, seat)
}

interface Family extends Partial<Pick<Manner, 'falls' | 'toss' | 'lug' | 'spots' | 'rises'>> {
  swap: keyof typeof SWAPS
  some?: keyof typeof RELEASES
  none: keyof typeof RELEASES
  seats: readonly [some: number, none: number]
  lean?: number
  shape?: Shape
  after?: Shape
}

export function manner({ swap, some = 'settled', none, seats, lean, shape = {}, after = shape, ...rest }: Family): Manner {
  const taken: Swap = { ...SWAPS[swap], ...(lean ? ROCKS(lean) : {}), moves: shaped(SWAPS[swap].moves, shape), kicks: shaped(SWAPS[swap].kicks, shape) }
  const ended = (kind: keyof typeof RELEASES): Release => ({ ...RELEASES[kind], moves: shaped(RELEASES[kind].moves, after), kicks: shaped(RELEASES[kind].kicks, after) })
  return { falls: [0, -1, 0], toss: [0.5, -0.4, 0.3], ...rest, some: joined(taken, ended(some), seats[0], shape.pace), none: joined(taken, ended(none), seats[1], shape.pace) }
}

const level = (x: number, y: number, z: number): Placing => ({ at: [x, y, z], along: [-0.3, 0.5, 0.8], across: [0, 0.85, -0.53] })
const thumbing = (x: number, y: number, z: number) => ({ poised: level(x + 34, y - 26, z - 6), slap: level(x, y, z) })

export const SLAP: Partial<Record<Spot, Placing>> = { poised: { at: [88, -4, 40], along: [-0.3, 0.8, 0.5], across: [0, 0.53, -0.85] }, slap: { at: [36, 26, 50], along: [-0.5, 0.74, 0.45], across: [0, 0.52, -0.85] } }

export const FAMILIES = {
  p38: manner({ swap: 'heel', none: 'slid', seats: [0.68, 0.6], toss: [0.4, -0.3, 0.2], shape: { tip: 0.9 } }),
  glock: manner({ swap: 'pistol', none: 'slid', seats: [0.63, 0.51], falls: [0, -0.93, -0.37], toss: [0.05, -0.9, 0], shape: { pace: 1.12, tip: 0.8, yaw: 1.7, roll: 1.4 }, after: { yaw: 1.5 } }),
  luger: manner({ swap: 'pistol', none: 'slid', seats: [0.66, 0.6], falls: [0, -0.86, -0.51], toss: [0.05, -0.9, -0.1], shape: { tip: 1.15, roll: 0.6, yaw: 0.5 }, after: { tip: -1.5, yaw: 0.5, roll: 0.7 } }),
  beretta: manner({ swap: 'pistol', none: 'thumbed', seats: [0.65, 0.58], falls: [0, -0.95, -0.31], toss: [0.05, -0.9, 0], spots: thumbing(34, 30, 24), shape: { pace: 0.94, roll: -0.9, yaw: 0.7 }, after: {} }),
  eagle: manner({ swap: 'pistol', some: 'tapped', none: 'slid', seats: [0.62, 0.5], falls: [0, -0.96, -0.27], toss: [0.03, -1, 0], shape: { lift: 1.3, tip: 1.3, push: 1.5 }, after: { push: 1.2, tip: 1.5 } }),
  heater: manner({ swap: 'heel', none: 'slid', seats: [0.7, 0.62], falls: [0, -1, 0], toss: [0.5, -0.2, 0.3], rises: true, shape: { pace: 0.95, tip: 1.2, lift: 1.3, roll: 1.2 }, after: { tip: 1.2 } }),
  sten: manner({ swap: 'aside', none: 'near', seats: [0.76, 0.6], toss: [1, 0.3, 0.1], spots: { pulled: { at: [250, -30, 118], along: [-0.25, 0.12, 0.96], across: [0.96, 0, 0.25] } } }),
  mac10: manner({ swap: 'heel', some: 'tapped', none: 'knob', seats: [0.64, 0.54], toss: [0.6, -0.2, 0.3], rises: true, shape: { pace: 1.06, tip: 1.1, lift: 1.2, roll: 1.3 }, after: {} }),
  mp40: manner({ swap: 'hauled', none: 'drawn', seats: [0.74, 0.58], toss: [0.6, 0.1, 0.4], rises: true }),
  thompson: manner({ swap: 'hauled', some: 'tapped', none: 'near', seats: [0.68, 0.6], toss: [0.7, 0, 0.1], shape: { pace: 0.95, tip: 0.7, roll: 1.2, yaw: 1.4 }, after: {} }),
  ppsh: manner({ swap: 'hauled', some: 'tapped', none: 'right', seats: [0.72, 0.66], toss: [0.5, -0.5, 0.2], shape: { pace: 1.08, tip: 1.2, lift: 1.2, roll: 0.8 }, after: { roll: 0.9 } }),
  p90: manner({ swap: 'topped', none: 'lifted', seats: [0.76, 0.6], toss: [0.9, 0.4, -0.2], rises: true, spots: { poised: { at: [92, 66, -70], along: [0.1, 0.62, 0.78], across: [0, 0.78, -0.62] }, mag: { at: [34, 88, -146], along: [0.1, 0.62, 0.78], across: [0, 0.78, -0.62] }, pulled: { at: [104, 128, -120], along: [0.1, 0.62, 0.78], across: [0, 0.78, -0.62] }, tapped: { at: [30, 122, -170], along: [0.1, 0.62, 0.78], across: [0, 0.78, -0.62] } }, after: { roll: 0.7 } }),
  aa12: manner({ swap: 'hauled', some: 'tapped', none: 'knob', seats: [0.7, 0.62], toss: [0.5, -0.5, 0.2], rises: true, shape: { tip: 1.1, lift: 1.3, side: 1.2 }, after: {} }),
  fal: manner({ swap: 'rocked', none: 'freed', seats: [0.76, 0.6], lean: -0.42, lug: [0.018, 0.162], toss: [0.6, 0.2, 0.5], rises: true, shape: { tip: 0.9, roll: 1.15 } }),
  stg44: manner({ swap: 'rocked', some: 'tapped', none: 'drawn', seats: [0.72, 0.6], lean: -0.36, lug: [0.004, 0.112], toss: [0.7, 0.1, 0.4], rises: true, shape: { pace: 0.94, yaw: 1.5, roll: 0.9 } }),
  m16: manner({ swap: 'rifle', some: 'tapped', none: 'slapped', seats: [0.6, 0.52], falls: [0, -1, -0.06], toss: [0.8, -0.6, 0], spots: SLAP, shape: { pace: 1.08, tip: 0.7, yaw: 1.8, roll: 1.35 }, after: {} }),
  famas: manner({ swap: 'behind', none: 'knob', seats: [0.68, 0.56], toss: [0.1, -0.9, 0], rises: true, after: {} }),
  aug: manner({ swap: 'behind', some: 'tapped', none: 'drawn', seats: [0.62, 0.54], toss: [0.4, -0.7, 0], rises: true, shape: { pace: 0.92, tip: 0.8, yaw: 1.5, roll: 1.1 } }),
  dragunov: manner({ swap: 'rocked', none: 'rightfreed', seats: [0.79, 0.64], lean: -0.5, lug: [0.02, 0.15], toss: [0.5, 0.3, 0.4], shape: { pace: 0.95, tip: 0.8, lift: 0.8 } }),
  barrett: manner({ swap: 'rocked', none: 'scoped', seats: [0.76, 0.68], lean: -0.34, lug: [0.02, 0.172], toss: [0.25, -0.7, 0.1], shape: { pace: 0.92, tip: 0.7, side: 1.2, roll: 0.8, yaw: 0.6 }, after: {} }),
  bar1918: manner({ swap: 'rifle', none: 'drawn', seats: [0.67, 0.57], toss: [0.05, -1, 0], rises: true, shape: { pace: 0.93, tip: 0.8, lift: 1.3, roll: 0.9 } }),
  rpk: manner({ swap: 'rocked', none: 'right', seats: [0.8, 0.68], lug: [0.012, 0.128], toss: [0.4, -0.3, 0.3], spots: { pulled: { at: [64, -224, 147], along: [0, 0.5, 0.87], across: [0, 0.87, -0.5] } }, shape: { pace: 1.06, lift: 1.4, tip: 1.1, roll: 1.1 }, after: {} }),
} as const satisfies Record<string, Manner>

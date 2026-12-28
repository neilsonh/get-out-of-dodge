import type { Beat, Spot } from './reload'

type Keys<T> = readonly (readonly [at: number, value: T])[]
interface Swap { left: Keys<Spot>; beats: Keys<Beat>; seated: number; end: number }

export const FRESH: Swap = {
  left: [[0.15, 'mag'], [0.19, 'mag'], [0.3, 'pulled'], [0.47, 'pouch'], [0.53, 'pouch'], [0.7, 'pulled'], [0.79, 'mag'], [0.83, 'mag']],
  beats: [[0.19, 'out'], [0.31, 'drop'], [0.5, 'fresh'], [0.785, 'in']],
  seated: 0.83, end: 1,
}

export const FLIP: Swap = {
  left: [[0.14, 'mag'], [0.18, 'mag'], [0.27, 'pulled'], [0.42, 'pulled'], [0.51, 'mag'], [0.55, 'mag']],
  beats: [[0.18, 'out'], [0.505, 'in']],
  seated: 0.55, end: 0.68,
}

const SPIN = [0.25, 0.43] as const
const ROLL = [0.23, 0.35, 0.47] as const
const FAR = 1.75

const eased = (from: number, to: number, at: number) => {
  const share = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return share * share * (3 - 2 * share)
}

export interface Flipped {
  spin: number
  roll: number
}

export function flipping({ flip, time }: { flip?: boolean; time: number }, clock: number, seated: boolean): Flipped {
  if (!flip || seated) return { spin: 0, roll: 0 }
  const at = clock / time
  return { spin: -Math.PI * eased(...SPIN, at), roll: -FAR * (eased(ROLL[0], ROLL[1], at) - eased(ROLL[1], ROLL[2], at)) }
}

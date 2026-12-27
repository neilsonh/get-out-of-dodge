type Aim = [ahead: number, right: number, up: number]

export interface Swing {
  upper: Aim
  fore: Aim
  wrist: number
  twist: number
  tip: number
  share: number
}

const CHOP = 0.1
const THROUGH = 0.1
const BACK = 0.34
const RAISE = 0.24

const COCKED: Swing = { upper: [-0.1, 0.6, 0.7], fore: [-0.45, 0.05, 0.85], wrist: -0.2, twist: -0.4, tip: -0.12, share: 1 }
const LOW: Swing = { ...COCKED, upper: [0.3, 0.6, -0.5], fore: [0.5, 0.2, 0.6], wrist: 0, twist: 0, tip: 0, share: 0 }
const MET: Swing = { upper: [0.85, 0.12, 0.2], fore: [1, -0.15, 0.05], wrist: 0.95, twist: 0.25, tip: 0.24, share: 1 }
const PAST: Swing = { upper: [0.6, 0, -0.75], fore: [0.65, -0.45, -0.6], wrist: 0.7, twist: 0.4, tip: 0.28, share: 1 }
const DONE: Swing = { ...PAST, wrist: 0, twist: 0, tip: 0, share: 0 }

export const lasting = (wind: number) => wind + THROUGH + BACK

export function swinging(clock: number, wind: number): Swing {
  const smooth = (part: number) => part * part * (3 - 2 * part)
  const chop = wind - CHOP
  const steps: [number, Swing, (part: number) => number][] = [
    [0, LOW, smooth],
    [Math.min(RAISE, chop), COCKED, smooth],
    [chop, COCKED, smooth],
    [wind, MET, (part) => part * part],
    [wind + THROUGH, PAST, (part) => part * (2 - part)],
    [lasting(wind), DONE, smooth],
  ]
  const next = Math.max(1, steps.findIndex(([time]) => time > clock))
  if (clock >= lasting(wind)) return DONE
  const [[start, from], [end, to, ease]] = [steps[next - 1], steps[next]]
  const part = ease(Math.max(0, (clock - start) / (end - start)))
  const mix = (a: number, b: number) => a + (b - a) * part
  const aim = (a: Aim, b: Aim) => a.map((value, i) => mix(value, b[i])) as Aim
  return { upper: aim(from.upper, to.upper), fore: aim(from.fore, to.fore), wrist: mix(from.wrist, to.wrist), twist: mix(from.twist, to.twist), tip: mix(from.tip, to.tip), share: mix(from.share, to.share) }
}

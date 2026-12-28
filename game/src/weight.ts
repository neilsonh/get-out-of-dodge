import { Spring } from './feel.ts'
import type { Spot } from './reload.ts'

const smooth = (share: number) => share * share * (3 - 2 * share)
const part = (value: number, from: number, to: number) => smooth(Math.min(1, Math.max(0, (value - from) / (to - from))))
const hump = (value: number, from: number, to: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, (value - from) / (to - from))))

const SEATED: Spot[] = ['mag', 'pushed', 'pressed', 'breech']

export function paced(from: Spot, to: Spot, raw: number) {
  if (from === to) return raw
  if (SEATED.includes(to) && from !== 'home' && from !== 'raised') return 0.84 * part(raw, 0, 0.7) + 0.16 * part(raw, 0.74, 1)
  if (SEATED.includes(from) && to !== 'home') return smooth(raw ** 1.3)
  if (from === 'pull' && to === 'back') return smooth(raw ** 1.25)
  if (from === 'back' && to === 'pull') return raw * raw
  return smooth(raw ** 0.82)
}

export const closing = (raw: number) => part(raw, 0.5, 1)
export const letting = (raw: number) => 1 - part(raw, 0, 0.35)
export const bowed = (share: number, far: number) => 4 * share * (1 - share) * Math.min(0.045, far * 0.2)
export const staggered = (share: number, finger: number) => Math.min(1, Math.max(0, share * 1.3 - ((4 - finger) / 3) * 0.3))
export const joining = (raise: number) => 1 - part(raise, 0.35, 0.95)

export interface Pull {
  from: Spot
  to: Spot
  raw: number
}

export class Weight {
  private springs = { lift: new Spring(19, 0.55), shove: new Spring(21, 0.6), tip: new Spring(15, 0.5), cant: new Spring(12, 0.6) }
  private clock = 0

  get lift() { return this.springs.lift.value }
  get shove() { return this.springs.shove.value }
  get tip() { return this.springs.tip.value }
  get cant() { return this.springs.cant.value }
  get drift() {
    const { clock } = this
    return {
      side: Math.sin(clock * 0.83) * 0.6 + Math.sin(clock * 1.9 + 1.3) * 0.28 + Math.sin(clock * 3.7) * 0.12,
      lift: Math.sin(clock * 1.07 + 0.7) * 0.55 + Math.sin(clock * 2.3) * 0.3 + Math.sin(clock * 4.3 + 2) * 0.15,
      roll: Math.sin(clock * 0.61 + 2.1) * 0.65 + Math.sin(clock * 1.43) * 0.35,
    }
  }

  jolt(kick: number, long: boolean) {
    const push = Math.min(1.6, kick * 30)
    this.springs.shove.push(push * (long ? 0.012 : 0.007))
    this.springs.tip.push(push * (long ? 0.02 : 0.045))
    this.springs.cant.push(push * (Math.random() - 0.35) * 0.05)
  }

  step(delta: number, pull: Pull | null, zoom: number) {
    this.clock += delta
    const goal = { lift: 0, shove: 0, tip: 0, cant: 0 }
    const aimed = 4 * zoom * (1 - zoom)
    goal.lift -= aimed * 0.012
    goal.cant -= aimed * 0.1
    if (pull) {
      const { from, to, raw } = pull
      if (SEATED.includes(from) && to !== from) {
        goal.lift -= hump(raw, 0, 0.6) * 0.022
        goal.tip -= hump(raw, 0, 0.6) * 0.06
      }
      if (SEATED.includes(to) && from !== to) {
        goal.lift += hump(raw, 0.68, 1.25) * 0.03 - hump(raw, 0.2, 0.75) * 0.008
        goal.tip += hump(raw, 0.68, 1.25) * 0.09
        goal.cant += hump(raw, 0, 0.8) * 0.08
      }
      if (to === 'pouch' || from === 'pouch') {
        const away = to === 'pouch' && from !== 'pouch' ? part(raw, 0.2, 1) : from === 'pouch' && to !== 'pouch' ? 1 - part(raw, 0.3, 0.9) : 1
        goal.cant += away * 0.17
        goal.tip += away * 0.05
        goal.lift -= away * 0.008
      }
      if (from === 'pull' && to === 'back') {
        goal.shove += part(raw, 0, 0.8) * 0.026
        goal.tip += part(raw, 0, 0.8) * 0.07
        goal.cant -= part(raw, 0, 0.8) * 0.09
      }
      if (from === 'back' && to === 'back') {
        goal.shove += 0.026
        goal.tip += 0.07
      }
      if (from === 'back' && to === 'pull') goal.shove -= part(raw, 0, 0.7) * 0.02
    }
    for (const [name, spring] of Object.entries(this.springs)) spring.step(delta, goal[name as keyof typeof goal])
  }
}

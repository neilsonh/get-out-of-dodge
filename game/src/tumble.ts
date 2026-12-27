import type { Point } from './town'

export type Fate = 'knock' | 'under' | 'over'

export const [SHOVED, HAULING] = [7, 14]
const [MIDDLE, THIN, FALL] = [0.9, 0.27, 13]
const [REST, RISE] = [0.9, 1.1]
const CLIMB = 16
const CRAWL = 1.3

export const fateOf = (fast: number): Fate => (fast < SHOVED ? 'knock' : fast < HAULING ? 'under' : 'over')

export interface Scene {
  top: (x: number, z: number) => number
  open: (x: number, z: number, high: number) => boolean
  out: (x: number, z: number) => Point
}

export class Tumble {
  readonly fate: Fate
  readonly yaw: number
  x: number
  z: number
  high = MIDDLE
  pitch = 0
  roll = 0
  limp = 0
  up = 0
  lain = 0
  landed = false
  private time = 0
  private vx: number
  private vz: number
  private vy = 0
  private air = 0
  private goal: number
  private rolled = false
  private wait: number

  constructor(fate: Fate, fast: number, [dx, dz]: Point, yaw: number, x: number, z: number, chance = Math.random) {
    this.fate = fate
    this.yaw = yaw
    this.x = x
    this.z = z
    const facing = Math.sin(yaw) * dx + Math.cos(yaw) * dz > 0 ? 1 : -1
    const over = fate === 'over'
    const drift = over ? (chance() - 0.5) * 2.4 : (chance() - 0.5) * 0.8
    const share = over ? 0.42 : 0.9
    this.vx = dx * fast * share + dz * drift
    this.vz = dz * fast * share - dx * drift
    if (over) {
      this.vy = 5.2 + Math.max(0, fast - HAULING) * 0.28
      this.air = (this.vy + Math.sqrt(this.vy ** 2 + 2 * FALL * (MIDDLE - THIN))) / FALL
    }
    this.goal = over ? -facing * Math.PI * (fast < 18 ? 1.5 : 2.5) : (facing * Math.PI) / 2
    this.wait = REST + chance() * 0.6
  }

  get facedown() {
    return Math.sin(this.goal) > 0
  }

  get knees() {
    return Math.sin(this.up * Math.PI)
  }

  get lowest() {
    return THIN * Math.abs(Math.sin(this.pitch)) + MIDDLE * Math.abs(Math.cos(this.pitch))
  }

  update(delta: number, alive: boolean, { top, open, out }: Scene): 'land' | 'roof' | 'risen' | null {
    this.time += delta
    const next: Point = [this.x + this.vx * delta, this.z + this.vz * delta]
    if (open(...next, this.high)) [this.x, this.z] = next
    else this.vx = this.vz = 0
    if (this.landed && alive && !this.up && this.lain > this.wait && top(this.x, this.z)) [this.vx, this.vz] = out(this.x, this.z).map((way) => way * CRAWL)
    const event = this.landed ? this.lie(delta, alive, top(this.x, this.z)) : this.fate === 'over' ? this.soar(delta, top(this.x, this.z)) : this.drop(delta)
    this.roll *= Math.exp(-3 * delta)
    return event
  }

  private slow(delta: number, grip: number) {
    const left = Math.exp(-grip * delta)
    this.vx *= left
    this.vz *= left
  }

  private soar(delta: number, top: number) {
    this.vy -= FALL * delta
    this.high += this.vy * delta
    const share = Math.min(0.96, this.time / this.air)
    this.pitch = this.goal * share
    this.limp = Math.min(0.7, this.time * 3)
    const roof = top ? top + THIN : 0
    if (this.high < roof) {
      this.high = Math.min(roof, this.high + CLIMB * delta)
      this.vy = Math.max(this.vy, 0)
      if (!this.rolled) {
        this.rolled = true
        return 'roof'
      }
    }
    if (roof || this.high > this.lowest) return null
    this.landed = true
    return 'land'
  }

  private drop(delta: number) {
    this.slow(delta, 4.5)
    const share = Math.min(1, this.time / (this.fate === 'under' ? 0.17 : 0.55))
    this.pitch = this.goal * share ** 1.6
    this.limp = share
    this.high = this.lowest
    if (share < 1) return null
    this.landed = true
    if (this.fate === 'under') this.roll = 0.7
    return 'land'
  }

  private lie(delta: number, alive: boolean, top: number) {
    this.lain += delta
    this.slow(delta, 5)
    const rising = alive && this.lain > this.wait && (this.up > 0 || !top)
    this.up = Math.min(1, Math.max(0, this.up + (rising ? delta / RISE : alive ? 0 : -delta * 3)))
    const share = this.up * this.up * (3 - 2 * this.up)
    const upright = Math.round(this.goal / (Math.PI * 2)) * Math.PI * 2
    const pose = this.goal + (upright - this.goal) * share
    this.pitch += (pose - this.pitch) * Math.min(1, delta * 14)
    this.limp += (1 - share - this.limp) * Math.min(1, delta * 12)
    this.high += (this.lowest - 0.42 * this.knees - this.high) * Math.min(1, delta * 18)
    return this.up >= 1 ? 'risen' : null
  }
}

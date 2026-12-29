import { known, type Guise } from './characters.ts'
import type { Target } from './cops'
import type { Field } from './field'
import { Tactics } from './tactics.ts'
import type { Point } from './town'
import { Train } from './train.ts'

export interface Self {
  yaw: number
  pitch: number
  sight: number
  cover: number
  noise: number
  low: boolean
  driving: boolean
  unknown: boolean
  alive: boolean
  gun: string | null
  melee: string
  armed: boolean
  sighted: boolean
  swing: number
  vx: number
  vz: number
  car: { gas: number; health: number; aimed: number } | null
  riding: boolean
  out: boolean
  guise: Guise
}

const KEEN = 0.7
const real = (value: unknown, most: number) => (typeof value === 'number' && Math.abs(value) <= most ? value : 0)

function wheel(given: unknown): Self['car'] {
  if (typeof given !== 'object' || given === null) return null
  const { gas, health, aimed } = given as Record<string, unknown>
  return { gas: real(gas, 1000), health: real(health, 1000), aimed: real(aimed, 2) }
}

function guise(given: unknown): Guise {
  const { who, worn, cop } = (typeof given === 'object' && given !== null ? given : {}) as Record<string, unknown>
  return { who: known(who) ? who : 0, worn: Number.isInteger(worn) ? Math.max(-1, Math.min(99, worn as number)) : -1, cop: cop === true }
}

export function readSelf(given: unknown): Self {
  const self = (typeof given === 'object' && given !== null ? given : {}) as Record<string, unknown>
  return {
    yaw: real(self.yaw, 1e5),
    pitch: real(self.pitch, 2),
    sight: real(self.sight, 500),
    cover: real(self.cover, 500),
    noise: real(self.noise, 200),
    low: self.low === true,
    driving: self.driving === true,
    unknown: self.unknown === true,
    alive: self.alive !== false,
    gun: typeof self.gun === 'string' ? self.gun : null,
    melee: typeof self.melee === 'string' ? self.melee : 'knife',
    armed: self.armed === true,
    sighted: self.sighted === true,
    swing: real(self.swing, 1),
    vx: real(self.vx, 50),
    vz: real(self.vz, 50),
    car: wheel(self.car),
    riding: self.riding === true,
    out: self.out === true,
    guise: guise(self.guise),
  }
}

export class Hunt {
  readonly seat: number
  readonly field: Field
  readonly tactics: Tactics
  readonly train: Train
  known: Point
  unseen: number
  searched = 0
  grace = 0
  target: Target
  self: Self = readSelf(null)

  constructor(seat: number, field: Field, position: Target['position'], unseen: number) {
    this.seat = seat
    this.field = field
    this.tactics = new Tactics(field)
    this.train = new Train(field)
    this.known = [position.x, position.z]
    this.unseen = unseen
    this.target = { position, sight: 0, cover: 0, low: false, noise: 0 }
  }

  get at(): Point {
    return [this.target.position.x, this.target.position.z]
  }

  spotted() {
    this.known = this.at
    this.unseen = 0
  }

  heard(self: Self) {
    this.self = self
    const { sight, cover, low, noise } = self
    Object.assign(this.target, { sight, cover, low, noise })
  }
}

export function quarry<One extends { seat: number; at: Point }>(hunts: One[], seat: number, x: number, z: number): One {
  const away = ({ at }: One) => Math.hypot(at[0] - x, at[1] - z)
  const best = hunts.reduce((a, b) => (away(b) < away(a) ? b : a))
  const now = hunts.find((one) => one.seat === seat)
  return now && away(best) > away(now) * KEEN ? now : best
}

import type { Shot, Trade } from './goods'

export const ODD = ['bow', 'crossbow', 'nailgun', 'chainsaw'] as const
export type Odd = (typeof ODD)[number]
export const HEAVY = ['sword', 'golf', 'guitar'] as const
export type Heavy = (typeof HEAVY)[number]

export const isOdd = (gun: string | null): gun is Odd => ODD.includes(gun as Odd)
export const isHeavy = (melee: string): melee is Heavy => HEAVY.includes(melee as Heavy)

const single = { pellets: 1, racks: null, voice: 'pistol' } as const

export const ODD_SHOTS: Record<Odd, Shot> = {
  bow: { ...single, label: 'Bow', price: 700, rack: 'Bows', damage: 460, reach: 120, wait: 0.2, spread: 0.01, clip: 1, spare: 30, reload: 0.95, feed: 'quiver', auto: false, kick: 0.004, unit: 'arrows' },
  crossbow: { ...single, label: 'Crossbow', price: 1400, rack: 'Bows', damage: 620, reach: 150, wait: 0.3, spread: 0.008, clip: 1, spare: 24, reload: 3.1, feed: 'span', auto: false, kick: 0.012, unit: 'bolts' },
  nailgun: { ...single, label: 'Nail gun', price: 1200, rack: 'Tools', damage: 48, reach: 24, wait: 0.085, spread: 0.035, clip: 40, spare: 320, reload: 1.9, feed: 'nails', auto: true, kick: 0.005, unit: 'nails' },
  chainsaw: { ...single, label: 'Chainsaw', price: 2600, rack: 'Tools', damage: 75, reach: 1.9, wait: 0.1, spread: 0.01, clip: 100, spare: 400, reload: 3.4, feed: 'fuel', auto: true, kick: 0, unit: 'fuel' },
}

export const ODD_NAMES: Record<Odd, string> = { bow: 'Cupid', crossbow: 'Cross Examiner', nailgun: 'Hammer Time', chainsaw: 'Family Reunion' }

export const FLIGHT: Record<Exclude<Odd, 'chainsaw'>, { speed: number; drop: number; lasts: number }> = {
  bow: { speed: 62, drop: 9.8, lasts: 4 },
  crossbow: { speed: 80, drop: 7, lasts: 4 },
  nailgun: { speed: 58, drop: 5, lasts: 0.42 },
}

export const NOISE: Record<Odd, number> = { bow: 0, crossbow: 0, nailgun: 26, chainsaw: 75 }
export const IDLING = 28
const [FULL, LEAST] = [0.8, 0.12]
export const pulled = (draw: number, delta: number, quick = false) => Math.min(1, draw + (delta * (quick ? 1.5 : 1)) / FULL)
export const looses = (draw: number) => draw >= LEAST
export const power = (draw: number) => {
  const share = Math.max(0, Math.min(1, draw))
  return { speed: 0.35 + 0.65 * share, force: 0.15 + 0.85 * share ** 1.6 }
}

export class Saw {
  running = false
  biting = false
  private owed = 0
  private bit = 0

  start() {
    this.running = true
  }

  stop() {
    this.running = this.biting = false
    this.owed = this.bit = 0
  }

  cut(delta: number, wanted: boolean, fuel: number, wait: number) {
    this.biting = this.running && wanted && fuel > 0
    if (!this.running || !wanted) return { burnt: 0, bites: 0 }
    this.owed += delta / 0.12
    this.bit += delta / wait
    const burnt = Math.min(fuel, Math.floor(this.owed))
    const bites = Math.floor(this.bit)
    this.owed -= Math.floor(this.owed)
    this.bit -= bites
    if (burnt >= fuel) this.stop()
    return { burnt, bites }
  }
}

export interface Blow {
  long: number
  lands: number
  reach: number
  cone: number
  many: number
  pause: number
  shake: number
  push: number
  flings: number
}

export const HEAVY_BLOWS: Record<Heavy, { label: string; damage: number; reach: number }> = {
  sword: { label: 'Sword', damage: 480, reach: 2.7 },
  golf: { label: 'Nine iron', damage: 420, reach: 2.7 },
  guitar: { label: 'Ukulele', damage: 640, reach: 2.5 },
}

export const BLOW: Record<Heavy, Blow> = {
  sword: { long: 0.52, lands: 0.21, reach: 2.7, cone: 0.25, many: 3, pause: 0.05, shake: 1.3, push: 1.1, flings: 0 },
  golf: { long: 0.98, lands: 0.5, reach: 2.7, cone: 0.35, many: 1, pause: 0.07, shake: 1.8, push: 3, flings: 12 },
  guitar: { long: 0.95, lands: 0.46, reach: 2.5, cone: 0.45, many: 2, pause: 0.1, shake: 2.3, push: 2, flings: 5 },
}

const PRICES: Record<Heavy, number> = { golf: 1100, guitar: 1300, sword: 1600 }
const heavy = (melee: Heavy) => ({ label: HEAVY_BLOWS[melee].label, price: PRICES[melee], detail: `${HEAVY_BLOWS[melee].damage} damage`, melee })

const CARRIED: Partial<Record<Trade, { guns: Odd[]; melee: Heavy[] }>> = {
  pawn: { guns: ['bow'], melee: ['sword', 'guitar'] },
  used: { guns: ['bow'], melee: ['sword'] },
  sport: { guns: ['bow', 'crossbow'], melee: ['golf'] },
  outdoors: { guns: ['bow', 'crossbow'], melee: ['golf'] },
  tools: { guns: ['nailgun', 'chainsaw'], melee: [] },
  music: { guns: [], melee: ['guitar'] },
}
const NARROW = new Set(['shoe_store', 'bike_store', 'ski_and_snowboard_store', 'skate_store', 'auto_parts_store', 'tire_shop'])

export function oddly(trade: Trade, what: string | null = null) {
  const kept = NARROW.has(what ?? '') ? undefined : CARRIED[trade]
  return { guns: kept?.guns ?? [], melee: (kept?.melee ?? []).map(heavy) }
}

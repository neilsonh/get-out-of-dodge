import { ARMED, boast, LIGHT, RACK, SHOTS, type Headline, type Trade } from './goods.ts'
import { EXTRA, POSTED, PRICES } from './odds.ts'
import { drive, milesApart, type Trip } from './places.ts'
import { squared } from './wares.ts'

export interface Store {
  trade: Trade
  name: string
  lon: number
  lat: number
}

export const TOWN = 10
const SECRET: Trade[] = ['army', 'surplus']
const RANK: Trade[] = ['army', 'surplus', 'guns', 'outdoors', 'pawn', 'mart']

export const fresh = () => Math.floor(Math.random() * 2 ** 31)

export function luckOf(text: string) {
  let state = 2166136261
  for (const letter of text) state = Math.imul(state ^ letter.codePointAt(0)!, 16777619)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
}

const named = (seed: number, { name, lon, lat }: Store) => `${seed}|${name}|${lon.toFixed(3)}|${lat.toFixed(3)}`

const priced = (least: number, most: number) => RACK.filter(({ gun, price }) => LIGHT.includes(SHOTS[gun!].rack) && price >= least && price <= most).map(({ gun }) => gun!)

function ordinary(trade: Trade, luck: () => number) {
  const gun = boast(trade, luck)
  if (!gun || SECRET.includes(trade)) return gun
  const { price } = SHOTS[gun]
  if (price >= PRICES.decent && price <= PRICES.ordinary) return gun
  const decent = priced(PRICES.decent, PRICES.ordinary)
  return decent[Math.floor(luck() * decent.length)]
}

export function headlines(seed: number, stores: Store[], trip: Trip, prizes: { lon: number; lat: number }[] = [], cost: (at: { lon: number; lat: number }) => number = () => 0): Headline[] {
  const best = priced(PRICES.prize, Infinity)
  const kept: Headline[] = prizes
    .filter((prize) => drive(trip, prize).open)
    .map(({ lon, lat }) => ({ gun: best[Math.floor(luckOf(named(seed, { trade: 'guns', name: '', lon, lat }))() * best.length)], trade: 'guns', name: '', lon, lat }))
  const ranked = stores
    .filter((store) => ARMED[store.trade] && drive(trip, store).open)
    .map((store) => ({ store, rank: RANK.indexOf(store.trade), luck: luckOf(named(seed, store)) }))
    .map((one) => ({ ...one, order: one.luck() }))
    .filter(({ store, order }) => !SECRET.includes(store.trade) || (order < POSTED && cost(store) >= EXTRA.least))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
  for (const { store: { trade, name, lon, lat }, luck } of ranked) {
    if (kept.some((other) => milesApart(other, { lon, lat }) < TOWN)) continue
    const gun = ordinary(trade, luck)
    if (gun) kept.push({ gun, trade, name, lon, lat })
  }
  return kept
}

export function promised(spot: { lon: number; lat: number }, ahead: Headline[]): Headline | null {
  return ahead.find((headline) => squared(spot, headline)) ?? null
}

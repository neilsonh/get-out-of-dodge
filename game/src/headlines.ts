import { ARMED, boast, type Headline, type Trade } from './goods.ts'
import { drive, milesApart, type Trip } from './places.ts'

export interface Store {
  trade: Trade
  name: string
  lon: number
  lat: number
}

export const TOWN = 10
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

export function headlines(seed: number, stores: Store[], trip: Trip): Headline[] {
  const ranked = stores
    .filter((store) => ARMED[store.trade] && drive(trip, store).open)
    .map((store) => ({ store, rank: RANK.indexOf(store.trade), luck: luckOf(named(seed, store)) }))
    .map((one) => ({ ...one, order: one.luck() }))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
  const kept: Headline[] = []
  for (const { store: { trade, name, lon, lat }, luck } of ranked) {
    if (kept.some((other) => milesApart(other, { lon, lat }) < TOWN)) continue
    const gun = boast(trade, luck)
    if (gun) kept.push({ gun, trade, name, lon, lat })
  }
  return kept
}

export function promised(spot: { lon: number; lat: number }, ahead: Headline[]): Headline | null {
  const [near] = ahead.map((headline) => ({ headline, away: milesApart(spot, headline) })).sort((a, b) => a.away - b.away)
  return near && near.away < TOWN / 2 ? near.headline : null
}

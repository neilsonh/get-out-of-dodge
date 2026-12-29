import { left } from './borders.ts'
import { ARMED, TRADES, type Trade } from './goods.ts'
import { luckOf } from './headlines.ts'
import { APART, EXTRA, PLAYABLE, SMALL } from './odds.ts'
import { drive, milesApart, type Trip } from './places.ts'
import { vaguely } from './vague.ts'
import { squared } from './wares.ts'

type At = { lon: number; lat: number }

export type Kind = 'box' | 'punch' | 'gun'
export type Stop = [lon: number, lat: number, food: number, armed: number]

export interface Find extends At {
  kind: Kind
}

const spot = ([lon, lat]: Stop): At => ({ lon, lat })

export const extra = (start: At, from: At, to: At) => milesApart(from, to) + left(start, to) - left(start, from)

export function small(stop: Stop, stops: Stop[]) {
  if (stop[2] < SMALL.least || stop[2] > SMALL.most) return false
  const at = spot(stop)
  let crowd = 0
  for (const other of stops) if (Math.abs(other[1] - stop[1]) < 0.5 && milesApart(at, spot(other)) <= SMALL.around) crowd += other[2]
  return crowd <= SMALL.crowd
}

export function finds(seed: number, start: At, stops: Stop[], kind: Kind): Find[] {
  const suits = (stop: Stop) => {
    if (kind === 'box') return small(stop, stops)
    if (stop[2] < PLAYABLE || (kind === 'gun' && !stop[3])) return false
    const more = extra(start, start, spot(stop))
    return more >= EXTRA.least && more <= EXTRA.most
  }
  const order = stops.map((stop) => ({ stop, luck: luckOf(`${seed}|${kind}|${stop[0]}|${stop[1]}`)() })).sort((a, b) => a.luck - b.luck)
  const kept: Find[] = []
  for (const { stop } of order) {
    const at = spot(stop)
    if (kept.every((other) => milesApart(other, at) >= APART[kind]) && suits(stop)) kept.push({ kind, ...at })
  }
  return kept
}

export const hidden = (seed: number, start: At, stops: Stop[]) => [...finds(seed, start, stops, 'box'), ...finds(seed, start, stops, 'punch')]

export const reachable = (trip: Trip, at: At) => drive(trip, at).open && drive(trip, vaguely(at)).open

export const holding = (at: At, all: Find[]) => all.filter((find) => squared(at, find)).map(({ kind }) => kind)

export function counter<T extends { trade: Trade; door: [number, number]; shut?: boolean }>(shops: T[], reached: (door: [number, number]) => boolean, luck: () => number): T | null {
  const open = shops.filter(({ door, shut }) => !shut && reached(door))
  const from = open.length ? open : shops.filter(({ shut }) => !shut)
  const plain = from.filter(({ trade }) => !ARMED[trade])
  const choice = [plain.filter(({ trade }) => TRADES[trade].gear && trade !== 'gas'), plain, from].find((some) => some.length) ?? []
  return choice[Math.floor(luck() * choice.length)] ?? null
}

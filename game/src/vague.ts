import { luckOf } from './headlines.ts'
import { METERS } from './places.ts'
import type { Trade } from './goods.ts'

type At = { lon: number; lat: number }

export const [NEAREST, VAGUE] = [250, 600]
export const GUNS: Trade[] = ['guns', 'outdoors', 'pawn', 'mart']

export function vaguely<T extends At>(store: T, about = ''): At {
  const luck = luckOf(`vague|${about}|${store.lon.toFixed(4)}|${store.lat.toFixed(4)}`)
  const [turn, off] = [luck() * Math.PI * 2, NEAREST + luck() * (VAGUE - NEAREST)]
  return { lon: store.lon + (Math.sin(turn) * off) / METERS / Math.cos((store.lat * Math.PI) / 180), lat: store.lat + (Math.cos(turn) * off) / METERS }
}

export interface Mark extends At {
  kind: 'guns' | 'gas'
}

export function marks<T extends At & { trade: Trade }>(stores: T[]) {
  return stores.flatMap((store): (Mark & { store: T })[] => {
    if (store.trade === 'gas') return [{ kind: 'gas', lon: store.lon, lat: store.lat, store }]
    return GUNS.includes(store.trade) ? [{ kind: 'guns', ...vaguely(store), store }] : []
  })
}

export function* nearby(spot: At, most = VAGUE, step = 75): Generator<At> {
  yield spot
  for (let off = step; off <= most; off += step) {
    for (let i = 0; i < 12; i++) {
      const turn = (i / 12) * Math.PI * 2
      yield { lon: spot.lon + (Math.sin(turn) * off) / METERS / Math.cos((spot.lat * Math.PI) / 180), lat: spot.lat + (Math.cos(turn) * off) / METERS }
    }
  }
}

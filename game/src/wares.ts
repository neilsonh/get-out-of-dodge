import { tradeOf, type Trade } from './goods.ts'
import { apart, SIZE } from './places.ts'

export interface Listing {
  name: string
  kind: string
  what: string
  lon: number
  lat: number
}

export const WARES: { icon: Trade; label: string; trades: Trade[] }[] = [
  { icon: 'meals', label: 'Food', trades: ['meals', 'food', 'coffee', 'bar', 'mart'] },
  { icon: 'guns', label: 'Guns', trades: ['guns', 'outdoors', 'pawn', 'mart', 'army', 'surplus'] },
  { icon: 'outdoors', label: 'Outdoors', trades: ['outdoors', 'sport'] },
  { icon: 'tools', label: 'Barricades', trades: ['tools', 'furniture', 'mart', 'used'] },
  { icon: 'medicine', label: 'Pharmacy', trades: ['medicine'] },
  { icon: 'clothes', label: 'Clothes', trades: ['clothes', 'mart'] },
  { icon: 'pawn', label: 'Pawn shop', trades: ['pawn'] },
  { icon: 'gas', label: 'Gas station', trades: ['gas'] },
  { icon: 'mart', label: 'Big store', trades: ['mart'] },
]

export function squared(spot: { lon: number; lat: number }, { lon, lat }: { lon: number; lat: number }) {
  return Math.max(apart({ lon, lat: spot.lat }, spot), apart({ lon: spot.lon, lat }, spot)) < SIZE / 2
}

export function within(spot: { lon: number; lat: number }, listings: Listing[]): Trade[] {
  return listings.filter((listing) => squared(spot, listing)).flatMap(({ name, kind, what }) => tradeOf(kind, what, name) ?? [])
}

export const tally = (sold: Trade[]) => WARES.map(({ icon, label, trades }) => ({ icon, label, count: sold.filter((trade) => trades.includes(trade)).length }))

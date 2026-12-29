import { tradeOf, type Trade } from './goods.ts'
import { apart, SIZE } from './places.ts'
import { KITCHENS } from './run.ts'
import { isWard, sites } from './wards.ts'

export interface Listing {
  name: string
  kind: string
  what: string
  lon: number
  lat: number
}

export const WARES: { icon: Trade; label: string; trades: Trade[] }[] = [
  { icon: 'guns', label: 'Guns', trades: ['guns', 'outdoors', 'pawn', 'mart', 'army', 'surplus'] },
  { icon: 'meals', label: 'Food', trades: ['meals', 'food', 'coffee', 'bar', 'mart'] },
  { icon: 'clothes', label: 'Clothes', trades: ['clothes', 'mart'] },
  { icon: 'tools', label: 'Barricades', trades: ['tools', 'furniture', 'mart', 'used'] },
  { icon: 'medicine', label: 'Medicine', trades: ['medicine', 'hospital', 'clinic'] },
  { icon: 'gas', label: 'Gas', trades: ['gas'] },
]

export function squared(spot: { lon: number; lat: number }, { lon, lat }: { lon: number; lat: number }) {
  return Math.max(apart({ lon, lat: spot.lat }, spot), apart({ lon: spot.lon, lat }, spot)) < SIZE / 2
}

export function within(spot: { lon: number; lat: number }, listings: Listing[]): Trade[] {
  const found = listings.filter((listing) => squared(spot, listing)).flatMap(({ name, kind, what, lon, lat }) => {
    const trade = tradeOf(kind, what, name)
    return trade ? [{ trade, name, lon, lat }] : []
  })
  const wards = found.flatMap(({ trade, ...rest }) => (isWard(trade) ? [{ trade, ...rest }] : []))
  return [...found.filter(({ trade }) => !isWard(trade)), ...sites(wards, apart)].map(({ trade }) => trade)
}

export const tally = (sold: Trade[]) => WARES.map(({ icon, label, trades }) => {
  const count = sold.filter((trade) => trades.includes(trade)).length
  return { icon, label, count: icon === 'meals' ? Math.min(KITCHENS, count) : count }
})

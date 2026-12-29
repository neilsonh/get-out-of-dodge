import found from './borders.json' with { type: 'json' }
import { milesApart } from './places.ts'
import { NEAR, open, stageAt, type Country } from './run.ts'
import type { Pack, Spot } from './trip.ts'

type At = { lon: number; lat: number }

export interface Crossing extends At {
  country: Country
  name: string
}

export const CROSSINGS = found as Crossing[]

export const isOpen = (start: At, crossing: At) => open(milesApart(start, crossing))

export function nearest(start: At, spot: At) {
  const ways = CROSSINGS.filter((crossing) => isOpen(start, crossing)).map((crossing) => ({ crossing, miles: milesApart(spot, crossing) }))
  return ways.reduce((a, b) => (b.miles < a.miles ? b : a))
}

export const left = (start: At, spot: At) => nearest(start, spot).miles

export const stageOf = (start: At, spot: At) => stageAt(left(start, start), left(start, spot))

export const toward = (start: At, from: At, spot: At) => left(start, spot) < left(start, from)

export function borderTown(start: At, spot: At) {
  const { crossing, miles } = nearest(start, spot)
  return miles <= NEAR ? crossing : null
}

export const startOf = (pack: Pick<Pack, 'start' | 'from'> | null, here: Spot | null = null) => pack?.start ?? pack?.from ?? here

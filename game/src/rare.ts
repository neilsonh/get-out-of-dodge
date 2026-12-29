import type { Gun } from './goods'

export const RARE = { heater: 0.03, uniform: 0.05 } as const

export type Rare = keyof typeof RARE
export type Prize = Gun | 'uniform'

export const isRare = (name: string): name is Rare => Object.hasOwn(RARE, name)

export function rarity(luck: number, has: (rare: Rare) => boolean): { rare: Rare | null; rest: number } {
  let from = 0
  for (const [rare, share] of Object.entries(RARE) as [Rare, number][]) {
    if (has(rare)) continue
    if (luck < from + share) return { rare, rest: 0 }
    from += share
  }
  return { rare: null, rest: (luck - from) / (1 - from) }
}

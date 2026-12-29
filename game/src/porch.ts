import type { Trade } from './goods'

type Point = [number, number]

const RANK: Trade[] = ['surplus', 'guns', 'outdoors', 'pawn', 'mart', 'hospital', 'clinic', 'sport', 'gas', 'medicine', 'tools', 'food', 'used', 'furniture', 'clothes', 'meals', 'coffee', 'bar']
const APART = 2.6
const MARGIN = 0.8

interface Found<T> {
  shop: T
  along: number
  long: number
}

const rank = (trade: Trade) => (RANK.indexOf(trade) + RANK.length + 1) % (RANK.length + 1)

export function spaced<T extends { trade: Trade; door: Point; out: Point }>(found: Found<T>[], open: (at: Point) => boolean) {
  const kept: T[] = []
  const free = ([x, z]: Point) => kept.every(({ door }) => Math.hypot(door[0] - x, door[1] - z) >= APART - 0.01)
  for (const { shop, along, long } of [...found].sort((a, b) => rank(a.shop.trade) - rank(b.shop.trade))) {
    const [ox, oz] = shop.out
    for (let step = 0; step <= Math.ceil(long / APART) * 2; step++) {
      const shift = Math.ceil(step / 2) * APART * (step % 2 ? 1 : -1)
      if (step && (along + shift < MARGIN || along + shift > long - MARGIN)) continue
      const door: Point = [shop.door[0] + oz * shift, shop.door[1] - ox * shift]
      if (!free(door) || (step && !open(door))) continue
      kept.push({ ...shop, door })
      break
    }
  }
  return kept
}

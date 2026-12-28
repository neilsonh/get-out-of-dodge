type Spot = { trade: string; at: [number, number] }

export function stamped<T extends Spot>(spots: T[], gap: number, alike: number, taken: [number, number][] = []) {
  const kept = new Set<T>()
  const placed: Spot[] = taken.map((at) => ({ trade: '', at }))
  const free = ({ trade, at: [x, y] }: T) => placed.every((other) => Math.hypot(other.at[0] - x, other.at[1] - y) >= (other.trade === trade ? alike : gap))
  const keep = (spot: T) => {
    kept.add(spot)
    placed.push(spot)
  }
  const kinds = [...new Set(spots.map(({ trade }) => trade))].map((trade) => spots.filter((spot) => spot.trade === trade))
  for (const same of kinds.sort((a, b) => a.length - b.length)) keep(same.find(free) ?? same[0])
  for (const spot of spots) if (!kept.has(spot) && free(spot)) keep(spot)
  return kept
}

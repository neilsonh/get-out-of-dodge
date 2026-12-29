export const WARDROBE = 'Clothes, one per town'

export type Sales = Record<string, Record<string, string[]>>

export function places<T extends { name: string }>(shops: T[]) {
  const seen = new Map<string, number>()
  return new Map(shops.map((shop) => {
    const count = (seen.get(shop.name) ?? 0) + 1
    seen.set(shop.name, count)
    return [shop, count > 1 ? `${shop.name} ${count}` : shop.name]
  }))
}

export function serving<T>(eateries: T[], away: (one: T) => number, luck: (one: T) => number, most: number) {
  const near = [...eateries].sort((a, b) => away(a) - away(b))
  const drawn = near.slice(1).map((one) => ({ one, luck: luck(one) })).sort((a, b) => a.luck - b.luck)
  return new Set([...near.slice(0, 1), ...drawn.slice(0, most - 1).map(({ one }) => one)])
}

export const gone = (sales: Sales, town: string, place: string, label: string, stock = 1) => (sales[town]?.[place]?.filter((sold) => sold === label).length ?? 0) >= stock

export function sell(sales: Sales, town: string, place: string, label: string, stock = 1): Sales {
  if (gone(sales, town, place, label, stock)) return sales
  return { ...sales, [town]: { ...sales[town], [place]: [...(sales[town]?.[place] ?? []), label] } }
}

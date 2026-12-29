export type Sales = Record<string, Record<string, string[]>>

export function places<T extends { name: string }>(shops: T[]) {
  const seen = new Map<string, number>()
  return new Map(shops.map((shop) => {
    const count = (seen.get(shop.name) ?? 0) + 1
    seen.set(shop.name, count)
    return [shop, count > 1 ? `${shop.name} ${count}` : shop.name]
  }))
}

export const gone = (sales: Sales, town: string, place: string, label: string) => sales[town]?.[place]?.includes(label) ?? false

export function sell(sales: Sales, town: string, place: string, label: string): Sales {
  if (gone(sales, town, place, label)) return sales
  return { ...sales, [town]: { ...sales[town], [place]: [...(sales[town]?.[place] ?? []), label] } }
}

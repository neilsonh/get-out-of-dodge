export interface Found {
  name: string
  where: string
  lon: number
  lat: number
  kind: 'town' | 'street' | 'spot'
  box?: [number, number, number, number]
}

interface Feature {
  properties: Record<string, unknown>
  geometry: { coordinates: [number, number] }
}

const MOST = 6
const KINDS: Record<string, Found['kind']> = { city: 'town', district: 'town', locality: 'town', county: 'town', street: 'street' }
const title = (text: string) => text.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase())

export const numbered = (text: string) => /^\s*\d+\s+\S/.test(text)

export function readPlaces(features: Feature[]): Found[] {
  const found = features.flatMap(({ properties, geometry }): Found[] => {
    const { name, housenumber, street, city, county, state, countrycode, osm_key, type, extent } = properties
    if (countrycode !== 'US') return []
    const label = name ?? [housenumber, street].filter(Boolean).join(' ')
    if (!label) return []
    const [lon, lat] = geometry.coordinates
    const kind = KINDS[String(type)] ?? (osm_key === 'place' ? 'town' : 'spot')
    const [west, north, east, south] = (extent as number[] | undefined) ?? []
    return [{ name: String(label), where: [city ?? county, state].filter(Boolean).join(', '), lon, lat, kind, ...(extent ? { box: [west, south, east, north] } : {}) }]
  })
  return [...found.filter(({ kind }) => kind === 'town'), ...found.filter(({ kind }) => kind !== 'town')]
}

export function readAddresses(matches: { matchedAddress: string; coordinates: { x: number; y: number } }[]): Found[] {
  return matches.map(({ matchedAddress, coordinates }) => {
    const [line, city, state] = matchedAddress.split(', ')
    return { name: title(line), where: `${title(city)}, ${state}`, lon: coordinates.x, lat: coordinates.y, kind: 'spot' }
  })
}

export function merge(...lists: Found[][]) {
  const seen = new Set<string>()
  return lists.flat().filter(({ name, where }) => {
    const key = `${name}|${where}`.toLowerCase()
    return !seen.has(key) && seen.add(key)
  }).slice(0, MOST)
}

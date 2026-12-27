export interface Place {
  id: string
  label: string
  lon: number
  lat: number
}

export interface Build extends Place {
  done: string[]
  stage: 'building' | 'ready' | 'failed'
  started: number
}

export const SIZE = 1600
const COUNTRY = { west: -125.2, east: -66.5, south: 24.2, north: 49.6 }
const METERS = 111320

export function nameTown({ label, lon, lat }: Omit<Place, 'id'>) {
  const word = label.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
  return `${word || 'place'}-${Math.round(lat * 1000)}-${Math.round(-lon * 1000)}`
}

export function readRequest(body: unknown): Omit<Place, 'id'> | null {
  const { label, lon, lat } = (body ?? {}) as Record<string, unknown>
  if (typeof label !== 'string' || typeof lon !== 'number' || typeof lat !== 'number') return null
  if (!(lon > COUNTRY.west && lon < COUNTRY.east && lat > COUNTRY.south && lat < COUNTRY.north)) return null
  return { label: label.trim().slice(0, 60) || 'Unnamed', lon: Number(lon.toFixed(5)), lat: Number(lat.toFixed(5)) }
}

export function outline(lon: number, lat: number, meters: number): [number, number][] {
  const up = meters / 2 / METERS
  const across = up / Math.cos((lat * Math.PI) / 180)
  return [
    [lon - across, lat - up],
    [lon + across, lat - up],
    [lon + across, lat + up],
    [lon - across, lat + up],
    [lon - across, lat - up],
  ]
}

export function apart(a: { lon: number; lat: number }, b: { lon: number; lat: number }) {
  const across = (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(across, a.lat - b.lat) * METERS
}

const STEPS: [string, number, string][] = [
  ['pull elevation', 35, 'Ground'],
  ['pull building', 55, 'Buildings'],
  ['scan', 85, '3D scan'],
  ['pull segment', 86, 'Roads'],
  ['pull place', 87, 'Stores'],
  ['pull aerial', 92, 'Aerial photo'],
  ['pull far', 130, 'Mountains'],
  ['pull outskirts', 131, 'Outskirts'],
  ['build', 134, 'Streets'],
  ['depth', 146, 'Building shapes'],
  ['photos', 150, 'Street photos'],
  ['street', 170, 'Sidewalks'],
  ['lots', 175, 'Parking lots'],
  ['sweep', 215, 'Storefronts'],
  ['distant', 218, 'Storefronts'],
]

export function progress(done: string[], seconds: number) {
  const next = STEPS.find(([step]) => !done.includes(step))
  if (!next) return { share: 1, label: 'Ready' }
  const reached = Math.max(0, ...STEPS.filter(([step]) => done.includes(step)).map(([, at]) => at).filter((at) => at < next[1]))
  const gap = next[1] - reached
  const crept = Math.max(0, seconds - reached)
  return { share: (reached + gap * 0.95 * (1 - Math.exp((-1.5 * crept) / gap))) / STEPS.at(-1)![1], label: next[2] }
}

const PULL: Record<string, number> = { city: 9000, town: 5000, village: 2500 }

export function nearestTown(spot: { lon: number; lat: number }, towns: { name: string; kind: string; lon: number; lat: number }[]) {
  const rank = (known: typeof towns) =>
    known
      .map((town) => ({ name: town.name, away: apart(spot, town), score: apart(spot, town) / (PULL[town.kind] ?? 1) }))
      .filter(({ away }) => away < 25000)
      .sort((a, b) => a.score - b.score)[0]?.name
  return rank(towns.filter(({ kind }) => kind in PULL)) ?? rank(towns) ?? `${spot.lat.toFixed(3)}, ${spot.lon.toFixed(3)}`
}

const MILE = 1609.34

export const milesApart = (a: { lon: number; lat: number }, b: { lon: number; lat: number }) => apart(a, b) / MILE

export function circle({ lon, lat }: { lon: number; lat: number }, miles: number): [number, number][] {
  const up = (miles * MILE) / METERS
  return Array.from({ length: 97 }, (_, i) => {
    const turn = ((i % 96) / 96) * Math.PI * 2
    return [lon + (Math.sin(turn) * up) / Math.cos((lat * Math.PI) / 180), lat + Math.cos(turn) * up]
  })
}

interface Trip {
  gas: number
  from?: { lon: number; lat: number } | null
  leaving?: boolean
}

export const LEAST = SIZE / MILE

export const same = (a: { lon: number; lat: number }, b: { lon: number; lat: number }) => apart(a, b) < 1

export function drive(trip: Trip, to: { lon: number; lat: number }) {
  if (!trip.from) return { miles: 0, open: true }
  const miles = Math.round(milesApart(trip.from, to))
  return { miles, open: miles <= trip.gas && !(trip.leaving && apart(trip.from, to) < SIZE && !same(trip.from, to)) }
}

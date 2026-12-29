export interface Place {
  id: string
  label: string
  lon: number
  lat: number
}

export interface Build extends Place {
  done: Record<string, number>
  stage: 'building' | 'ready' | 'failed'
  started: number
  count?: [painted: number, all: number]
}

export const SIZE = 1600
const COUNTRY = { west: -125.2, east: -66.5, south: 24.2, north: 49.6 }
export const METERS = 111320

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

export const STEPS: Record<string, [number, string, ...string[]]> = {
  'pull elevation': [4, 'Ground'],
  'pull building': [4, 'Buildings'],
  'pull building_part': [4, 'Buildings'],
  'pull segment': [4, 'Roads'],
  'pull place': [4, 'Stores'],
  'pull water': [4, 'Water'],
  'pull land_use': [4, 'Parks'],
  'pull infrastructure': [4, 'Parking lots'],
  'pull outskirts': [4, 'Outskirts'],
  'pull aerial': [40, 'Aerial photo'],
  scan: [30, '3D scan', 'pull elevation', 'pull building'],
  photos: [35, 'Street photos', 'pull building'],
  'pull far': [9, 'Mountains', 'pull aerial', 'scan'],
  features: [15, 'Street signs', 'pull elevation', 'photos'],
  build: [7, 'Streets', 'pull elevation', 'pull building', 'pull building_part', 'pull segment', 'pull place', 'pull water', 'pull land_use', 'pull aerial', 'scan'],
  steeples: [3, 'Rooftops', 'build'],
  depth: [10, 'Building shapes', 'steeples'],
  horizon: [2, 'Mountains', 'build', 'pull far', 'pull outskirts'],
  landmarks: [30, 'Landmarks', 'steeples'],
  objects: [2, 'Street signs', 'depth', 'features'],
  street: [35, 'Sidewalks', 'objects'],
  lots: [7, 'Parking lots', 'street', 'pull infrastructure'],
  sweep: [85, 'Storefronts', 'scan', 'depth', 'photos'],
  distant: [2, 'Storefronts', 'sweep', 'landmarks'],
}
const GROWING = new Set(['landmarks', 'street', 'sweep'])
const [CROWDED, SMALLEST, STEADY] = [30, 0.3, 0.7]

function busy({ photos, 'pull building': asked }: Record<string, number>) {
  return photos === undefined ? 1 : Math.min(1, Math.max(SMALLEST, (photos - (asked ?? 0)) / CROWDED))
}

function remaining(usual: number, spent: number) {
  const slow = usual * (1 - STEADY)
  return spent < usual * STEADY ? usual - spent : slow ** 2 / (spent - usual * STEADY + slow)
}

export function progress(done: Record<string, number>, seconds: number, count?: Build['count']) {
  const size = busy(done)
  const ahead: Record<string, { left: number; label: string }> = {}
  let last = { left: 0, label: 'Ready' }
  for (const [step, [most, label, ...after]] of Object.entries(STEPS)) {
    if (step in done) continue
    const usual = GROWING.has(step) ? most * size : most
    const waits = after.filter((need) => need in ahead).map((need) => ahead[need])
    const wait = waits.reduce((a, b) => (b.left > a.left ? b : a), { left: 0, label })
    const ready = Math.max(0, ...after.map((need) => done[need] ?? 0))
    const spent = Math.max(0, seconds - ready)
    const counted = step === 'sweep' && count?.[0] ? (spent / count[0]) * (count[1] - count[0]) : null
    ahead[step] = { left: wait.left + (waits.length ? usual : counted ?? remaining(usual, spent)), label: step === 'sweep' && !waits.length && count ? `${label} ${count[0]} of ${count[1]}` : wait.label }
    if (ahead[step].left > last.left) last = ahead[step]
  }
  return { share: last.left ? seconds / (seconds + last.left) : 1, label: last.label }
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

export const MILE = 1609.34

export const milesApart = (a: { lon: number; lat: number }, b: { lon: number; lat: number }) => apart(a, b) / MILE

export function circle({ lon, lat }: { lon: number; lat: number }, miles: number): [number, number][] {
  const up = (miles * MILE) / METERS
  return Array.from({ length: 97 }, (_, i) => {
    const turn = ((i % 96) / 96) * Math.PI * 2
    return [lon + (Math.sin(turn) * up) / Math.cos((lat * Math.PI) / 180), lat + Math.cos(turn) * up]
  })
}

export interface Trip {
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

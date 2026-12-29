import type { Field } from './field'
import { spaced } from './porch'
import { drivable } from './roofs'
import { tradeOf, type Good, type Trade } from './goods'
import { isWard, metres, sites, type Ward } from './wards'
import { nearestOnSegment, nearestRoad, NearRoads, type Building, type Place, type Point, type TownData } from './town'

export interface Shop {
  name: string
  trade: Trade
  door: Point
  out: Point
  goods: Good[]
  stand?: boolean
  shut?: boolean
  what?: string | null
}

function center(points: Point[]): Point {
  return [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, z]) => sum + z, 0) / points.length]
}

function area(points: Point[]) {
  return Math.abs(points.reduce((sum, [x, z], i) => sum + x * points[(i + 1) % points.length][1] - points[(i + 1) % points.length][0] * z, 0)) / 2
}

const STANDS: { trade: Trade; name: string; beaten: Trade[] }[] = [
  { trade: 'garage', name: 'Garage sale', beaten: ['garage', 'tools', 'furniture', 'guns', 'outdoors', 'mart', 'surplus', 'pawn', 'used', 'sport'] },
  { trade: 'stand', name: 'Lemonade stand', beaten: ['stand', 'meals', 'food', 'gas', 'coffee', 'medicine'] },
]
const EMPTY = 130
const [FEWEST, SHARE] = [6, 0.12]
const POSTED = 500
const [SMALL, LARGE] = [50, 380]

interface Doorway {
  score: number
  door: Point
  out: Point
  road: number
  along: number
  long: number
}

function doorway(building: Building, x: number, z: number, step: number, streets: NearRoads, field: Field) {
  let best: Doorway | null = null
  building.points.forEach((a, i) => {
    const b = building.points[(i + 1) % building.points.length]
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (long < 1.5) return
    const hit = nearestOnSegment(x, z, a, b)
    const out: Point = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long]
    const door: Point = [hit.x + out[0] * step, hit.z + out[1] * step]
    if (field.solid(...door)) return
    const road = streets.nearest(...door).distance
    const score = road + hit.distance * 0.5
    if (!best || score < best.score) best = { score, door, out, road, along: Math.hypot(hit.x - a[0], hit.z - a[1]), long }
  })
  return best as Doorway | null
}

export function findShops(data: TownData, matches: Map<Building, Place[]>, field: Field) {
  const streets = new NearRoads(data.roads.filter(drivable), 60)
  const found: { shop: Shop; along: number; long: number }[] = []
  const wards: { trade: Ward; name: string; at: Point; one: (typeof found)[number] }[] = []
  for (const [building, places] of matches) {
    for (const place of places) {
      const trade = tradeOf(place.kind, place.what, place.name)
      const spot = trade && trade !== 'army' && doorway(building, ...place.at, 1.6, streets, field)
      if (!trade || !spot) continue
      const one = { shop: { name: place.name, trade, door: spot.door, out: spot.out, goods: [], what: place.what ?? place.kind }, along: spot.along, long: spot.long }
      if (isWard(trade)) wards.push({ trade, name: place.name, at: place.at, one })
      else found.push(one)
    }
  }
  found.push(...sites(wards, metres).map(({ one }) => one))
  const shops = spaced(found, (at) => !field.solid(...at))
  return [...shops, ...findStands(data, matches, field, streets, shops)]
}

function findStands(data: TownData, matches: Map<Building, Place[]>, field: Field, streets: NearRoads, shops: Shop[]) {
  const posts = data.places.filter(({ kind, what, name }) => tradeOf(kind, what, name) === 'army').map(({ at }) => at)
  const homes = data.buildings
    .filter((building) => !matches.has(building))
    .map((building) => ({ building, middle: center(building.points), area: area(building.points) }))
    .filter((home) => home.area > SMALL && home.area < LARGE && posts.every(([x, z]) => Math.hypot(x - home.middle[0], z - home.middle[1]) > POSTED))
    .sort((a, b) => a.building.seed - b.building.seed)
  const stands: Shop[] = []
  const taken = new Set<Building>()
  const most = Math.max(FEWEST, Math.round(shops.length * SHARE))
  for (const { trade, name, beaten } of STANDS) {
    const rivals = shops.filter((shop) => beaten.includes(shop.trade)).map(({ door }) => door)
    let count = 0
    for (const { building, middle } of homes) {
      if (count >= most) break
      if (taken.has(building) || rivals.some(([x, z]) => Math.hypot(x - middle[0], z - middle[1]) < EMPTY)) continue
      const spot = doorway(building, ...middle, 3.6, streets, field)
      if (!spot || spot.road > 22 || spot.road < 5) continue
      taken.add(building)
      count++
      rivals.push(spot.door)
      stands.push({ name, trade, door: spot.door, out: spot.out, goods: [], stand: true })
    }
  }
  return stands
}

export function stationSpots(data: TownData) {
  return data.places
    .filter(({ kind }) => kind === 'police_station')
    .map(({ at }): Point => {
      const { x, z } = nearestRoad(data.roads, ...at)
      return [x, z]
    })
}

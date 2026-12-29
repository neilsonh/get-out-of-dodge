import * as THREE from 'three'
import { sectors } from './herd'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { uncrowded } from './crowd'
import { nearestOnSegment, nearestRoad, type Ground, type Lots, type Point, type Road, type TownData } from './town'

export const STREETS = new Set(['trunk', 'primary', 'secondary', 'tertiary'])
const CELL = 25
const FILLED = 0.82

export class RoadIndex {
  private cells = new Map<string, { road: Road; a: Point; b: Point }[]>()

  constructor(roads: Road[]) {
    for (const road of roads) {
      if (road.width < 4) continue
      for (let i = 1; i < road.points.length; i++) {
        const [a, b] = [road.points[i - 1], road.points[i]]
        for (let x = Math.floor((Math.min(a[0], b[0]) - 12) / CELL); x <= (Math.max(a[0], b[0]) + 12) / CELL; x++) {
          for (let z = Math.floor((Math.min(a[1], b[1]) - 12) / CELL); z <= (Math.max(a[1], b[1]) + 12) / CELL; z++) {
            const key = `${x},${z}`
            if (!this.cells.has(key)) this.cells.set(key, [])
            this.cells.get(key)!.push({ road, a, b })
          }
        }
      }
    }
  }

  covers(x: number, z: number, margin: number, except?: string | null) {
    const near = this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []
    return near.some(
      ({ road, a, b }) =>
        (except === undefined || road.name !== except) &&
        nearestOnSegment(x, z, a, b).distance < road.width / 2 + margin,
    )
  }
}

interface Spot {
  x: number
  z: number
  angle: number
  pick: number
}

function alongside(data: TownData, index: RoadIndex, step: number, offset: (road: Road) => number, gap: number, only: Set<Road> | null = null) {
  const spots: Spot[] = []
  for (const road of data.roads) {
    if (!STREETS.has(road.kind) || road.width < 8 || (only && !only.has(road))) continue
    for (let i = 1; i < road.points.length; i++) {
      const [a, b] = [road.points[i - 1], road.points[i]]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const [dx, dz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
      for (let along = step / 2; along < length; along += step) {
        for (const side of [-1, 1]) {
          const x = a[0] + dx * along - dz * side * offset(road)
          const z = a[1] + dz * along + dx * side * offset(road)
          if (index.covers(x, z, gap, road.name)) continue
          spots.push({ x, z, angle: Math.atan2(dx * side, dz * side), pick: chance(x, z) })
        }
      }
    }
  }
  return spots
}

const chance = (x: number, z: number) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1

const spotsOf = (data: TownData, spots: Spot[]) => uncrowded(spots, data.buildings.map(({ points }) => points))

export function parkingSpots(data: TownData, index: RoadIndex, lots: Lots | null) {
  const curbs = lots && new Set(lots.parked.map((i) => data.roads[i]))
  const beside = alongside(data, index, 6.1, (road) => road.width / 2 - 1.2, 5, curbs).filter((spot) => spot.pick < 0.68)
  if (!lots) return spotsOf(data, beside)
  const stalls = lots.stalls
    .map(([x, z, angle]) => ({ x, z, angle: chance(z, x) < 0.14 ? angle + Math.PI : angle, pick: chance(x, z) }))
    .filter((spot) => chance(spot.z + 7, spot.x) < FILLED)
  return spotsOf(data, [...beside, ...stalls])
}

const MAST = 6.5
const SECTOR = 200
const HIGHWAY = 14
const CURBSIDE = 4

function guessedHeight({ road, distance }: { road: Road; distance: number }) {
  return road.width >= HIGHWAY || distance > road.width / 2 + CURBSIDE ? 8.8 : 0
}

export function addLamps(scene: THREE.Object3D, data: TownData, ground: Ground, index: RoadIndex, mapped: { x: number; z: number }[], measured: [number, number, number][] | null) {
  const known = new Map<string, ReturnType<typeof nearestRoad>>()
  const roadBy = (x: number, z: number) => {
    const key = `${x},${z}`
    const road = known.get(key) ?? nearestRoad(data.roads, x, z)
    known.set(key, road)
    return road
  }
  const guessed = mapped.length ? mapped : alongside(data, index, 26, (road) => road.width / 2 + 0.6, 0.5)
  const spots = measured ? measured.filter((light) => light[2] > 0).map(([x, z, height]) => ({ x, z, height })) : guessed.map(({ x, z }) => ({ x, z, height: guessedHeight(roadBy(x, z)) }))
  const posts = spots.filter(({ height }) => height < MAST)
  const masts = spots.filter(({ height }) => height >= MAST)
  const post = mergeGeometries([
    new THREE.CylinderGeometry(0.17, 0.22, 0.7, 8).translate(0, 0.35, 0),
    new THREE.CylinderGeometry(0.055, 0.08, 3.4, 8).translate(0, 2.1, 0),
    new THREE.CylinderGeometry(0.16, 0.06, 0.18, 8).translate(0, 3.85, 0),
    new THREE.CylinderGeometry(0.03, 0.2, 0.22, 8).translate(0, 4.5, 0),
  ])
  const bulb = new THREE.SphereGeometry(0.22, 12, 10).translate(0, 4.17, 0)
  const mast = new THREE.CylinderGeometry(0.06, 0.11, 1, 10).translate(0, 0.5, 0)
  const sweep = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -0.9, 0.04), new THREE.Vector3(0, -0.12, 0.5), new THREE.Vector3(0, 0, 2.2))
  const arm = mergeGeometries([
    new THREE.TubeGeometry(sweep, 10, 0.034, 6),
    new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.26, 0.2, 0.66).translate(0, -0.03, 2.42),
    new THREE.CylinderGeometry(0.065, 0.065, 0.06, 10),
  ])
  const foot = new THREE.CylinderGeometry(0.17, 0.2, 0.28, 10).translate(0, 0.14, 0)
  const lens = new THREE.BoxGeometry(0.17, 0.03, 0.42).translate(0, -0.04, 2.44)
  const glow = new THREE.MeshStandardMaterial({ color: '#f5ecd6', emissive: '#ffc872', emissiveIntensity: 0 })
  const dark = new THREE.MeshStandardMaterial({ color: '#1f2624', roughness: 0.6 })
  const steel = new THREE.MeshStandardMaterial({ color: '#8c9196', roughness: 0.55, metalness: 0.5 })
  const dummy = new THREE.Object3D()
  const place = (geometry: THREE.BufferGeometry, material: THREE.Material, group: typeof spots, tall: boolean, part: 'pole' | 'top' | 'base' = 'base') => {
    if (!group.length) return
    for (const mine of sectors(group.flatMap(({ x, z }) => [x, z]), SECTOR)) {
      const mesh = new THREE.InstancedMesh(geometry, material, mine.length)
      mine.forEach((from, i) => {
        const { x, z, height } = group[from]
        dummy.position.set(x, ground.at(x, z) + (part === 'top' ? height : tall ? 0 : 0.2), z)
        dummy.scale.set(1, part === 'pole' ? height : 1, 1)
        if (tall) {
          const road = roadBy(x, z)
          dummy.rotation.y = Math.atan2(road.x - x, road.z - z)
        } else dummy.rotation.y = 0
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      })
      mesh.castShadow = true
      mesh.computeBoundingSphere()
      scene.add(mesh)
    }
  }
  place(post, dark, posts, false)
  place(bulb, glow, posts, false)
  place(mast, steel, masts, true, 'pole')
  place(foot, steel, masts, true)
  place(arm, steel, masts, true, 'top')
  place(lens, glow, masts, true, 'top')
  const glows = spots.map(({ x, z, height }) => {
    if (height < MAST) return { x, z, reach: 13, bright: 0.9 }
    const road = roadBy(x, z)
    const turn = Math.atan2(road.x - x, road.z - z)
    return { x: x + Math.sin(turn) * 2.4, z: z + Math.cos(turn) * 2.4, reach: 21, bright: 1.1 }
  })
  return { glow, glows, lamps: spots.map(({ x, z }): Point => [x, z]) }
}

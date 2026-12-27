import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { leftovers, type Leftover } from './alleys'
import { tradeOf, type Trade } from './goods'
import { spread } from './props'
import type { RoadIndex } from './streets'
import type { Building, Ground, Place, TownData } from './town'

const SEATED: Trade[] = ['meals', 'coffee', 'bar']
const REACH = 70

function painted(geometry: THREE.BufferGeometry, color: string) {
  const { r, g, b } = new THREE.Color(color)
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: flat.getAttribute('position').count }, () => [r, g, b]).flat(), 3))
  return flat
}

export const box = (wide: number, tall: number, deep: number, x: number, y: number, z: number, color: string) => painted(new THREE.BoxGeometry(wide, tall, deep).translate(x, y, z), color)
export const post = (radius: number, tall: number, x: number, y: number, z: number, color: string) => painted(new THREE.CylinderGeometry(radius, radius, tall, 12).translate(x, y, z), color)

function dumpster() {
  const [body, rib, lid] = ['#2f4a3a', '#294133', '#1d1f20']
  return [
    box(1.8, 0.95, 0.95, 0, 0.62, 0, body),
    ...[-0.6, 0, 0.6].map((x) => box(0.07, 0.9, 1.03, x, 0.62, 0, rib)),
    box(1.88, 0.07, 1.03, 0, 1.08, 0, rib),
    ...[-0.46, 0.46].map((x) => painted(new THREE.BoxGeometry(0.88, 0.04, 1.04).rotateX(0.07).translate(x, 1.15, 0), lid)),
    ...[-0.98, 0.98].map((x) => box(0.12, 0.1, 0.55, x, 0.78, 0, rib)),
    ...[-0.75, 0.75].flatMap((x) => [-0.38, 0.38].map((z) => painted(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12).rotateZ(Math.PI / 2).translate(x, 0.08, z), lid))),
  ]
}

function planter() {
  const greens = ['#4b6637', '#587543', '#3f5a30']
  const leaves = Array.from({ length: 26 }, (_, i) => {
    const [turn, lean] = [i * 2.4, 0.35 + ((i * 7) % 5) * 0.09]
    const tall = 0.32 + ((i * 11) % 7) * 0.035
    return painted(new THREE.ConeGeometry(0.055, tall, 4).translate(0, tall / 2, 0).rotateX(lean).rotateY(turn).translate(-0.5 + ((i * 0.618) % 1), 0.48, (((i * 0.377) % 1) - 0.5) * 0.22), greens[i % 3])
  })
  return [box(1.2, 0.46, 0.46, 0, 0.23, 0, '#6d5139'), box(1.24, 0.05, 0.5, 0, 0.46, 0, '#5b422e'), box(1.1, 0.02, 0.36, 0, 0.485, 0, '#2c2119'), ...leaves]
}

function crates() {
  const crate = (x: number, y: number, z: number, turn: number) => {
    const wood = ['#8a6a45', '#7b5d3c', '#94744e']
    const slats = [0.06, 0.2, 0.34].flatMap((up, i) => [
      new THREE.BoxGeometry(0.5, 0.1, 0.02).translate(0, up, 0.19),
      new THREE.BoxGeometry(0.5, 0.1, 0.02).translate(0, up, -0.19),
      new THREE.BoxGeometry(0.02, 0.1, 0.38).translate(0.25, up, 0),
      new THREE.BoxGeometry(0.02, 0.1, 0.38).translate(-0.25, up, 0),
    ].map((one) => painted(one, wood[i])))
    return [...slats, painted(new THREE.BoxGeometry(0.48, 0.02, 0.36).translate(0, 0.02, 0), '#5e472e')].map((one) => one.rotateY(turn).translate(x, y, z))
  }
  return [...crate(-0.27, 0, 0.02, 0.06), ...crate(0.28, 0, -0.03, -0.1), ...crate(-0.2, 0.4, 0, -0.16)]
}

function table() {
  const [iron, cloth] = ['#26282a', '#a8462f']
  const chair = (side: number) => [
    box(0.38, 0.03, 0.38, side * 0.56, 0.45, 0, iron),
    box(0.03, 0.42, 0.38, side * 0.75, 0.66, 0, iron),
    ...[-0.16, 0.16].flatMap((x) => [-0.16, 0.16].map((z) => post(0.012, 0.45, side * 0.56 + x, 0.225, z, iron))),
  ]
  return [
    post(0.36, 0.03, 0, 0.73, 0, iron),
    post(0.025, 2.35, 0, 1.17, 0, '#8d8f90'),
    post(0.22, 0.05, 0, 0.025, 0, iron),
    painted(new THREE.ConeGeometry(0.95, 0.36, 8, 1, true).translate(0, 2.3, 0), cloth),
    ...chair(-1),
    ...chair(1),
  ]
}

const SHAPES: Record<Leftover, () => THREE.BufferGeometry[]> = { dumpster, planter, crates, table }

export function addBacks(scene: THREE.Object3D, data: TownData, matches: Map<Building, Place[]>, cars: { points: [number, number][] }[], roads: RoadIndex, ground: Ground) {
  const shops = [...matches].filter(([building]) => !building.gable).map(([building, places]) => ({ building, food: places.some(({ kind, what }) => SEATED.includes(tradeOf(kind, what)!)) }))
  const middles = cars.map(({ points }) => [(points[0][0] + points[2][0]) / 2, (points[0][1] + points[2][1]) / 2])
  const pieces = leftovers(shops, data.buildings, (x, z) => roads.covers(x, z, -1) || middles.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 3.2))
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05, side: THREE.DoubleSide })
  for (const [kind, build] of Object.entries(SHAPES) as [Leftover, () => THREE.BufferGeometry[]][]) {
    const mine = pieces.filter((piece) => piece.kind === kind)
    if (mine.length) spread(scene, mergeGeometries(build()), material, mine, ground, 0.03, REACH)
  }
  return pieces
}

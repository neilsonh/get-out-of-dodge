import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box, post } from './backs'
import type { Shop } from './doors'
import type { Field } from './field'
import type { Walls } from './player'
import { armLength, entrances, PIVOT } from './gates'
import { gateSpots } from './stations'
import type { RoadIndex } from './streets'
import { nearestRoad, NearRoads, type Ground, type Point, type TownData } from './town'

const HALF = 1.3
const BEAM = 1.05
const [OPENED, SWING] = [1.35, 2.2]
const [WALKING, DRIVING] = [6, 26]
const BAGS: Point[] = [[-2.3, -0.2], [-2.3, 2]]

function sandbags(x: number, z: number, turn: number) {
  return [0, 1, 2].flatMap((row) => Array.from({ length: 5 - (row % 2) }, (_, i) => {
    const bag = new THREE.CapsuleGeometry(0.13, 0.32, 3, 8).rotateZ(Math.PI / 2).scale(1, 0.75, 1.15).translate((i - (4 - (row % 2)) / 2) * 0.56, 0.11 + row * 0.18, 0)
    return tinted(bag.rotateY(turn).translate(x, 0, z), row % 2 ? '#a3916b' : '#94835f')
  }))
}

function tinted(geometry: THREE.BufferGeometry, color: string) {
  const { r, g, b } = new THREE.Color(color)
  const flat = geometry.toNonIndexed()
  flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: flat.getAttribute('position').count }, () => [r, g, b]).flat(), 3))
  return flat
}

function guardhouse() {
  const [wall, trim, glass, dark] = ['#b7ab8d', '#4b5136', '#27323a', '#22261f']
  return mergeGeometries([
    box(HALF * 2 + 0.3, 1.34, HALF * 2 + 0.3, 0, -0.53, 0, '#a9a69e'),
    box(HALF * 2, 1.05, HALF * 2, 0, 0.66, 0, wall),
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(0.18, 1.2, 0.18, x * (HALF - 0.09), 1.78, z * (HALF - 0.09), wall))),
    box(HALF * 2 - 0.12, 1.2, HALF * 2 - 0.12, 0, 1.78, 0, glass),
    box(HALF * 2, 0.24, HALF * 2, 0, 2.48, 0, wall),
    box(HALF * 2 + 0.7, 0.16, HALF * 2 + 0.7, 0, 2.68, 0, trim),
    box(0.86, 2.02, 0.05, 0, 1.15, HALF + 0.01, trim),
    box(0.6, 0.6, 0.06, 0, 1.75, HALF + 0.02, glass),
    box(0.05, 0.16, 0.05, 0.32, 1.12, HALF + 0.05, dark),
    box(0.05, 0.42, 0.05, -0.95, 2.95, HALF + 0.1, dark),
    box(0.05, 0.42, 0.05, 0.95, 2.95, HALF + 0.1, dark),
    post(0.05, 6.6, -1.75, 2.7, -1.6, '#8f9497'),
    ...sandbags(-2.3, 0.9, Math.PI / 2),
  ])
}

function flag() {
  const canvas = document.createElement('canvas')
  canvas.width = 380
  canvas.height = 200
  const pen = canvas.getContext('2d')!
  for (let i = 0; i < 13; i++) {
    pen.fillStyle = i % 2 ? '#e9e6df' : '#9c2a30'
    pen.fillRect(0, (i * 200) / 13, 380, 200 / 13 + 1)
  }
  pen.fillStyle = '#26345c'
  pen.fillRect(0, 0, 152, (7 * 200) / 13)
  pen.fillStyle = '#e9e6df'
  for (let row = 0; row < 9; row++) for (let i = 0; i < (row % 2 ? 5 : 6); i++) {
    pen.beginPath()
    pen.arc(12.7 + i * 25.300 + (row % 2) * 12.700, 10.800 + row * 10.800, 3.600, 0, Math.PI * 2)
    pen.fill()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const cloth = new THREE.PlaneGeometry(1.7, 0.9, 16, 1).translate(0.87, 0, 0)
  const at = cloth.getAttribute('position')
  for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * 4.200) * 0.09 * at.getX(i))
  cloth.computeVertexNormals()
  const mesh = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide }))
  mesh.position.set(-1.72, 5.45, -1.6)
  return mesh
}

function sign(name: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 128
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#3c4329'
  pen.fillRect(0, 0, 768, 128)
  pen.strokeStyle = '#d8cfa8'
  pen.lineWidth = 6
  pen.strokeRect(9, 9, 750, 110)
  pen.fillStyle = '#ece5c8'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.font = "700 66px 'Arial Narrow', Arial, sans-serif"
  pen.fillText(name.toUpperCase(), 384, 67, 710)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.45, 0.05), new THREE.MeshStandardMaterial({ map, roughness: 0.8 }))
  board.position.set(0, 3.1, HALF + 0.15)
  return board
}

function arm(length: number) {
  const count = Math.max(4, Math.round(length / 0.6))
  const step = length / count
  return mergeGeometries([
    ...Array.from({ length: count }, (_, i) => box(0.07, 0.12, step, 0, 0, (i + 0.5) * step, i % 2 ? '#e8e4da' : '#a92a20')),
    box(0.22, 0.34, 0.5, 0, -0.05, -0.4, '#22261f'),
  ])
}

interface Barrier {
  beam: THREE.Mesh
  middle: Point
  rest: number
  lift: number
}

export function addPosts(scene: THREE.Scene, data: TownData, ground: Ground, walls: Walls, field: Field, roads: RoadIndex, reached: (at: Point) => boolean) {
  const drivable = data.roads.filter(({ width }) => width >= 5)
  const ways = entrances(data.roads)
  const [streets, gateways] = [new NearRoads(drivable.length ? drivable : data.roads, 60), new NearRoads(ways, 60)]
  const spots = gateSpots(data.places, (x, z) => !field.solid(x, z) && reached([x, z]) && !roads.covers(x, z, 0.6), (x, z) => Math.min(gateways.nearest(x, z).distance, streets.nearest(x, z).distance + 15))
  const barriers: Barrier[] = []
  if (!spots.length) return { shops: [] as Shop[], update: () => undefined }
  const geometry = guardhouse()
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
  const shops = spots.map(({ name, spot: [x, z] }): Shop => {
    const way = nearestRoad(ways, x, z)
    const length = way.distance < 20 ? armLength(way.distance, way.road.width) : 0
    const road = length ? way : nearestRoad(drivable.length ? drivable : data.roads, x, z)
    const long = Math.hypot(road.x - x, road.z - z) || 1
    const out: Point = [(road.x - x) / long, (road.z - z) / long]
    const at = (across: number, ahead: number): Point => [x + out[1] * across + out[0] * ahead, z - out[0] * across + out[1] * ahead]
    const corners = [at(HALF, HALF), at(HALF, -HALF), at(-HALF, -HALF), at(-HALF, HALF)]
    const body = new THREE.Mesh(geometry, material)
    const parts: THREE.Mesh[] = [flag(), sign(name)]
    body.add(...parts)
    body.position.set(x, Math.max(...corners.map((corner) => ground.at(...corner))) + 0.03, z)
    body.rotation.y = Math.atan2(out[0], out[1])
    if (length) {
      const stand = new THREE.Mesh(box(0.3, 2, 0.3, PIVOT[0], 0.18, PIVOT[1], '#4b5136'), material)
      const beam = new THREE.Mesh(arm(length), material)
      const tip = ground.at(...at(PIVOT[0], PIVOT[1] + length)) + BEAM
      const rest = Math.atan2(tip - body.position.y - BEAM, length)
      beam.position.set(PIVOT[0] + 0.2, BEAM, PIVOT[1])
      beam.rotation.x = -rest
      barriers.push({ beam, middle: at(PIVOT[0], PIVOT[1] + length / 2), rest, lift: 0 })
      parts.push(stand, beam)
      body.add(stand, beam)
    }
    for (const part of [body, ...parts]) part.castShadow = part.receiveShadow = true
    scene.add(body)
    corners.forEach((spot, i) => walls.add(spot, corners[(i + 1) % 4]))
    field.block(corners)
    const bags = BAGS.map(([across, ahead]) => at(across, ahead))
    walls.add(bags[0], bags[1])
    field.block(bags)
    return { name, trade: 'army', door: at(0, HALF + 0.9), out, goods: [] }
  })
  return {
    shops,
    update(delta: number, x: number, z: number, driving: boolean) {
      for (const barrier of barriers) {
        const { beam, middle, rest } = barrier
        const goal = Number(Math.hypot(middle[0] - x, middle[1] - z) < (driving ? DRIVING : WALKING))
        barrier.lift += Math.max(-delta * SWING, Math.min(delta * SWING, goal - barrier.lift))
        beam.rotation.x = -(rest + (OPENED - rest) * barrier.lift * barrier.lift * (3 - 2 * barrier.lift))
      }
    },
  }
}

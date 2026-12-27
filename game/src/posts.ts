import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box, post } from './backs'
import type { Shop } from './doors'
import type { Field } from './field'
import type { Walls } from './player'
import { gateSpots } from './stations'
import type { RoadIndex } from './streets'
import { nearestRoad, NearRoads, type Ground, type Point, type TownData } from './town'

const HALF = 1.3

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
  const stripes = Array.from({ length: 9 }, (_, i) => box(0.5, 0.11, 0.07, 2.2 + i * 0.5, 1.02, 0.4, i % 2 ? '#e8e4da' : '#a92a20'))
  return mergeGeometries([
    box(HALF * 2 + 0.3, 0.14, HALF * 2 + 0.3, 0, 0.07, 0, '#a9a69e'),
    box(HALF * 2, 1.05, HALF * 2, 0, 0.66, 0, wall),
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(0.18, 1.2, 0.18, x * (HALF - 0.09), 1.78, z * (HALF - 0.09), wall))),
    box(HALF * 2 - 0.12, 1.2, HALF * 2 - 0.12, 0, 1.78, 0, glass),
    box(HALF * 2, 0.24, HALF * 2, 0, 2.48, 0, wall),
    box(HALF * 2 + 0.7, 0.16, HALF * 2 + 0.7, 0, 2.68, 0, trim),
    box(0.86, 2.02, 0.05, 0, 1.15, HALF + 0.01, trim),
    box(0.6, 0.6, 0.06, 0, 1.75, HALF + 0.02, glass),
    box(0.05, 0.16, 0.05, 0.32, 1.12, HALF + 0.05, dark),
    box(0.3, 1.15, 0.3, 1.85, 0.6, 0.4, trim),
    ...stripes,
    post(0.05, 6, -1.9, 3, 0.9, '#8f9497'),
    ...sandbags(-2.3, 2.3, 0.25),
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
  mesh.position.set(-1.87, 5.45, 0.9)
  return mesh
}

export function addPosts(scene: THREE.Scene, data: TownData, ground: Ground, walls: Walls, field: Field, roads: RoadIndex, reached: (at: Point) => boolean): Shop[] {
  const drivable = data.roads.filter(({ width }) => width >= 5)
  const streets = new NearRoads(drivable.length ? drivable : data.roads, 60)
  const spots = gateSpots(data.places, (x, z) => !field.solid(x, z) && reached([x, z]) && !roads.covers(x, z, 0.6), (x, z) => streets.nearest(x, z).distance)
  if (!spots.length) return []
  const geometry = guardhouse()
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
  return spots.map(({ name, spot: [x, z] }) => {
    const road = nearestRoad(drivable.length ? drivable : data.roads, x, z)
    const long = Math.hypot(road.x - x, road.z - z) || 1
    const out: Point = [(road.x - x) / long, (road.z - z) / long]
    const body = new THREE.Mesh(geometry, material)
    const pole = flag()
    body.add(pole)
    body.position.set(x, ground.at(x, z) + 0.03, z)
    body.rotation.y = Math.atan2(out[0], out[1])
    body.castShadow = body.receiveShadow = pole.castShadow = true
    scene.add(body)
    const corner = (across: number, ahead: number): Point => [x + out[1] * across * HALF + out[0] * ahead * HALF, z - out[0] * across * HALF + out[1] * ahead * HALF]
    const corners = [corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1)]
    corners.forEach((spot, i) => walls.add(spot, corners[(i + 1) % 4]))
    field.block(corners)
    const ahead = HALF + 0.9
    return { name, trade: 'army', door: [x + out[0] * ahead, z + out[1] * ahead], out, goods: [] }
  })
}

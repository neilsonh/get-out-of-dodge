import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box, post } from './backs'
import type { Field } from './field'
import { badge } from './icons'
import { drivable } from './roofs'
import type { Walls } from './player'
import { pumpSpots } from './stations'
import type { RoadIndex } from './streets'
import { nearestRoad, NearRoads, type Ground, type Point, type TownData } from './town'

const [LONG, WIDE] = [1.5, 0.55]
const MARGIN = 0.6

function shape() {
  const [white, red, dark, steel] = ['#d9dad6', '#a92a20', '#17191b', '#8f9497']
  const unit = (x: number) => [
    box(0.8, 1.35, 0.5, x, 0.87, 0, white),
    box(0.84, 0.3, 0.54, x, 1.7, 0, red),
    box(0.84, 0.16, 0.54, x, 0.26, 0, red),
    ...[-1, 1].flatMap((side) => [
      box(0.5, 0.26, 0.02, x, 1.32, side * 0.255, dark),
      box(0.16, 0.2, 0.02, x + 0.18, 1.02, side * 0.255, steel),
      box(0.1, 0.3, 0.12, x - 0.3, 0.98, side * 0.3, dark),
      box(0.05, 0.05, 0.2, x - 0.3, 1.1, side * 0.36, steel),
      post(0.016, 0.72, x - 0.36, 0.66, side * 0.3, dark),
      box(0.24, 0.03, 0.03, x - 0.26, 0.31, side * 0.3, dark),
    ]),
  ]
  return mergeGeometries([
    box(LONG * 2, 0.16, WIDE * 2, 0, 0.08, 0, '#a9a69e'),
    ...unit(-0.62),
    ...unit(0.62),
    ...[-1, 1].map((side) => post(0.07, 0.95, side * (LONG - 0.14), 0.55, 0, '#c9a227')),
  ])
}

export class Pumps {
  readonly spots: Point[]

  constructor(scene: THREE.Scene, data: TownData, ground: Ground, walls: Walls, field: Field, roads: RoadIndex, reached: (at: Point) => boolean) {
    const streetList = data.roads.filter(drivable)
    const streets = new NearRoads(streetList, 60)
    this.spots = pumpSpots(data.places, (x, z) => !field.solid(x, z) && reached([x, z]) && !roads.covers(x, z, MARGIN), (x, z) => streets.nearest(x, z).distance)
    if (!this.spots.length) return
    const geometry = shape()
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 })
    const map = new THREE.CanvasTexture(badge('gas'))
    map.colorSpace = THREE.SRGBColorSpace
    for (const [x, z] of this.spots) {
      const road = nearestRoad(streetList, x, z)
      const long = Math.hypot(road.dx, road.dz) || 1
      const [dx, dz] = [road.dx / long, road.dz / long]
      const body = new THREE.Mesh(geometry, material)
      body.position.set(x, ground.at(x, z) + 0.03, z)
      body.rotation.y = Math.atan2(-dz, dx)
      body.castShadow = body.receiveShadow = true
      const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, toneMapped: false }))
      mark.scale.setScalar(0.62)
      mark.position.set(x, body.position.y + 2.5, z)
      scene.add(body, mark)
      const corner = (along: number, across: number): Point => [x + dx * along * LONG - dz * across * WIDE, z + dz * along * LONG + dx * across * WIDE]
      const corners = [corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1)]
      corners.forEach((spot, i) => walls.add(spot, corners[(i + 1) % 4]))
      field.block(corners)
    }
  }

  near(x: number, z: number, touch: number) {
    return this.spots.some(([px, pz]) => Math.hypot(px - x, pz - z) < touch)
  }
}

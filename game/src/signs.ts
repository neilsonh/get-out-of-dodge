import * as THREE from 'three'
import type { Board, BuiltFront } from './buildings'
import { signSpot } from './kit'
import type { TallSign } from './tallsigns'
import { inside, nearestOnSegment, type Building, type Ground, type Place, type TownData } from './town'

const REACH = 110
const FAR_SIGN = 260
const BOARDS = [['#8c1d1d', '#ffffff'], ['#1d3f73', '#ffffff'], ['#f1efe8', '#22262a'], ['#1f5a3a', '#ffffff'], ['#25282b', '#f4f1e8'], ['#f1efe8', '#9a2020'], ['#c98a1c', '#1f1a12']]

export function matchPlaces(data: TownData) {
  const matches = new Map<Building, Place[]>()
  for (const place of data.places) {
    const [x, z] = place.at
    let best: Building | null = null
    let distance = 10
    for (const building of data.buildings) {
      const [bx, bz] = building.points[0]
      if (Math.abs(bx - x) > 90 || Math.abs(bz - z) > 90) continue
      if (inside(building.points, x, z)) {
        best = building
        break
      }
      building.points.forEach((a, i) => {
        const gap = nearestOnSegment(x, z, a, building.points[(i + 1) % building.points.length]).distance
        if (gap < distance) {
          distance = gap
          best = building
        }
      })
    }
    if (best) matches.set(best, [...(matches.get(best) ?? []), place])
  }
  return matches
}

function label(text: string, background: string, color: string, ratio = 5.33, modern = false) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = Math.max(48, Math.round(768 / ratio))
  const [w, h] = [canvas.width, canvas.height]
  const pen = canvas.getContext('2d')!
  pen.fillStyle = background
  pen.fillRect(0, 0, w, h)
  pen.strokeStyle = color
  pen.lineWidth = 4
  if (!modern) pen.strokeRect(5, 5, w - 10, h - 10)
  let size = Math.round(h * 0.62)
  do pen.font = `700 ${size}px ${modern ? 'Helvetica, Arial, sans-serif' : 'Georgia, serif'}`
  while (pen.measureText(text).width > w - 44 && (size -= 2) > 16)
  pen.fillStyle = color
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(text, w / 2, h / 2 + 2, w - 40)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

interface Sign {
  reach: number
  object: THREE.Object3D
  x: number
  z: number
  draw: () => void
  drawn: boolean
}

export class Signs {
  private signs: Sign[] = []
  private scene: THREE.Scene

  constructor(scene: THREE.Scene, data: TownData, ground: Ground, built: BuiltFront[], boards: Board[], tall: TallSign[]) {
    this.scene = scene
    const streets = data.roads.filter((road) => road.name)
    for (const front of built) this.addShopSigns(front)
    for (const board of boards) this.addBoard(board)
    for (const sign of tall) this.addTallSign(sign, ground)
    this.addStreetSigns(streets, ground)
  }

  private addTallSign({ x, z, angle, names }: TallSign, ground: Ground) {
    const group = new THREE.Group()
    const steel = new THREE.MeshStandardMaterial({ color: '#4a4d50', roughness: 0.6, metalness: 0.4 })
    const [wide, each] = [4.2, names.length > 1 ? 1.05 : 1.7]
    const top = 5.2 + names.length * each
    const faces: [THREE.MeshStandardMaterial, string][] = []
    for (const side of names.length > 1 ? [-1.6, 1.6] : [0]) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.35, top, 0.35), steel)
      pole.position.set(side, top / 2 - 0.3, 0)
      pole.castShadow = true
      group.add(pole)
    }
    names.forEach((name, i) => {
      const material = new THREE.MeshStandardMaterial({ roughness: 0.5 })
      const panel = new THREE.Mesh(new THREE.BoxGeometry(wide, each - 0.08, 0.5), [steel, steel, steel, steel, material, material])
      panel.position.y = top - each * (i + 0.5)
      panel.castShadow = true
      group.add(panel)
      faces.push([material, name])
    })
    group.position.set(x, ground.at(x, z), z)
    group.rotation.y = angle
    this.add(group, x, z, () => {
      for (const [material, name] of faces) this.write(material, name, wide / each)
    }, FAR_SIGN)
  }

  private write(material: THREE.MeshStandardMaterial, text: string, ratio: number) {
    const [paper, ink] = BOARDS[(text.length * 7 + text.charCodeAt(0)) % BOARDS.length]
    material.map = label(text, paper, ink, ratio, true)
    material.emissiveMap = material.map
    material.emissive.set('#ffffff')
    material.emissiveIntensity = 0.12
    material.needsUpdate = true
  }

  private addBoard({ text, position, angle, width, tall }: Board) {
    const material = new THREE.MeshStandardMaterial({ roughness: 0.55 })
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, tall, 0.12), material)
    mesh.position.set(...position)
    mesh.rotation.y = angle
    this.add(mesh, position[0], position[2], () => this.write(material, text, width / tall))
  }

  private addShopSigns({ building, front, floor, shape }: BuiltFront) {
    for (const sign of front.signs) {
      const spot = signSpot(building, front, floor, sign, shape)
      const material = new THREE.MeshStandardMaterial({ roughness: 0.7 })
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(spot.width, spot.tall, 0.06), material)
      mesh.position.set(...spot.position)
      mesh.rotation.y = spot.angle
      mesh.castShadow = true
      this.add(mesh, spot.position[0], spot.position[2], () => {
        material.map = label(sign.text, sign.board, sign.ink, spot.width / spot.tall)
        material.needsUpdate = true
      })
    }
  }

  private addStreetSigns(streets: TownData['roads'], ground: Ground) {
    const used = new Set<string>()
    for (const road of streets) {
      const [x, z] = road.points[0]
      const next = road.points[1]
      const length = Math.hypot(next[0] - x, next[1] - z) || 1
      const key = `${road.name}|${Math.round(x / 40)}|${Math.round(z / 40)}`
      if (used.has(key)) continue
      used.add(key)
      const aside = road.width / 2 + 1.2
      const px = x + ((next[0] - x) / length) * 6 - ((next[1] - z) / length) * aside
      const pz = z + ((next[1] - z) / length) * 6 + ((next[0] - x) / length) * aside
      const group = new THREE.Group()
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 3, 6),
        new THREE.MeshLambertMaterial({ color: '#8b8f92' }),
      )
      post.position.y = 1.5
      const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.45), material)
      plate.position.y = 3.1
      const back = plate.clone()
      back.rotation.y = Math.PI
      back.position.z = -0.03
      material.side = THREE.FrontSide
      group.add(post, plate, back)
      group.position.set(px, ground.at(px, pz), pz)
      group.rotation.y = Math.atan2(-(next[1] - z), next[0] - x)
      this.add(group, px, pz, () => {
        material.map = label(road.name!, '#1d5c3c', '#ffffff')
        material.needsUpdate = true
      })
    }
  }

  private add(object: THREE.Object3D, x: number, z: number, draw: () => void, reach = REACH) {
    object.visible = false
    this.scene.add(object)
    this.signs.push({ object, x, z, draw, drawn: false, reach })
  }

  update(x: number, z: number) {
    for (const sign of this.signs) {
      const near = Math.abs(sign.x - x) < sign.reach && Math.abs(sign.z - z) < sign.reach
      if (near && !sign.drawn) {
        sign.draw()
        sign.drawn = true
      }
      sign.object.visible = near
    }
  }
}

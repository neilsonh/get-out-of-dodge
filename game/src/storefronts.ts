import * as THREE from 'three'
import type { Shop } from './doors'
import { badge } from './icons'
import { placard } from './outlines'
import type { Ground } from './town'

const YARD = 90
const FAINT = 34
const CLEAR = 24
const HIGH = 2.7
const ROOF = 3.85
const WIDE = 0.62

function table(name: string) {
  const box = (wide: number, tall: number, deep: number, x: number, y: number, z: number, color: string) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(wide, tall, deep), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }))
    mesh.position.set(x, y, z)
    return mesh
  }
  const body = new THREE.Group()
  body.add(box(1.9, 0.05, 0.75, 0, 0.75, 0, '#d9d6cc'))
  for (const x of [-0.85, 0.85]) for (const z of [-0.3, 0.3]) body.add(box(0.04, 0.75, 0.04, x, 0.37, z, '#6b6f73'))
  if (name === 'Garage sale') {
    body.add(box(0.5, 0.32, 0.4, -0.6, 0.93, 0, '#a67c4c'), box(0.36, 0.24, 0.3, 0.05, 0.89, 0.1, '#8d6a42'), box(0.18, 0.4, 0.18, 0.5, 0.97, -0.08, '#3f6f8a'), box(0.85, 1.9, 0.05, 1.5, 0.98, -0.3, '#7f5e3c'))
    body.children[body.children.length - 1].rotation.x = -0.12
  } else {
    const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.3, 12), new THREE.MeshStandardMaterial({ color: '#e8d24a', roughness: 0.2 }))
    jug.position.set(-0.45, 0.93, 0)
    body.add(jug)
    for (const x of [0, 0.2, 0.4]) body.add(box(0.08, 0.12, 0.08, x, 0.84, 0.1, '#e9e4d8'))
  }
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.65), new THREE.MeshStandardMaterial({ map: placard(name), roughness: 0.95, side: THREE.DoubleSide }))
  board.position.set(0, 0.43, 0.4)
  body.add(board)
  body.traverse((node) => {
    node.castShadow = node.receiveShadow = true
  })
  return body
}

export class Storefronts {
  private badges = new Map<Shop['trade'], THREE.Texture>()
  private marks = new Map<Shop, THREE.Sprite>()
  private stands = new Map<Shop, THREE.Group>()
  readonly found = new Set<Shop>()
  added: (body: THREE.Object3D) => void = () => undefined

  constructor(private scene: THREE.Scene, private shops: Shop[], private ground: Ground) {}

  update(x: number, z: number) {
    for (const shop of this.shops) {
      if (shop.shut) continue
      const away = Math.hypot(shop.door[0] - x, shop.door[1] - z)
      this.point(shop, away)
      if (away < FAINT) this.found.add(shop)
      if (!shop.stand) continue
      const stand = this.stands.get(shop)
      if (stand) stand.visible = away < YARD
      else if (away < YARD) this.set(shop)
    }
  }

  private point(shop: Shop, away: number) {
    let mark = this.marks.get(shop)
    if (!mark && away > FAINT) return
    if (!mark) {
      mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.picture(shop.trade), transparent: true, depthWrite: false, toneMapped: false }))
      mark.scale.setScalar(WIDE)
      mark.position.set(shop.door[0] - shop.out[0] * 0.7, this.ground.at(...shop.door) + (shop.trade === 'army' ? ROOF : HIGH), shop.door[1] - shop.out[1] * 0.7)
      this.marks.set(shop, mark)
      this.scene.add(mark)
    }
    mark.visible = away < FAINT
    mark.material.opacity = Math.min(1, (FAINT - away) / (FAINT - CLEAR))
  }

  shrink(x: number, z: number) {
    for (const mark of this.marks.values()) if (mark.visible) mark.scale.setScalar(WIDE * Math.min(1, (Math.hypot(mark.position.x - x, mark.position.z - z) + 1.6) / 9))
  }

  private picture(trade: Shop['trade']) {
    const known = this.badges.get(trade)
    if (known) return known
    const map = new THREE.CanvasTexture(badge(trade))
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    this.badges.set(trade, map)
    return map
  }

  private set(shop: Shop) {
    const body = table(shop.name)
    const [x, z] = [shop.door[0] - shop.out[0] * 1.2, shop.door[1] - shop.out[1] * 1.2]
    const [ox, oz] = shop.out
    const high = [-0.9, 0, 0.9].flatMap((side) => [-0.4, 0.45].map((ahead) => this.ground.at(x + ox * ahead - oz * side, z + oz * ahead + ox * side)))
    body.position.set(x, Math.max(...high) + 0.17, z)
    body.rotation.y = Math.atan2(shop.out[0], shop.out[1])
    this.stands.set(shop, body)
    this.scene.add(body)
    this.added(body)
  }
}

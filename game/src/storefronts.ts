import * as THREE from 'three'
import type { Shop } from './doors'
import { chalk, placard } from './outlines'
import type { Ground } from './town'

const FAINT = 15
const BOLD = 9
const PROUD = 0.42
const YARD = 90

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
  private drawings = new Map<string, THREE.Texture>()
  private shown = new Map<Shop, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>()

  private stands = new Map<Shop, THREE.Group>()
  added: (body: THREE.Object3D) => void = () => undefined

  constructor(private scene: THREE.Scene, private shops: Shop[], private ground: Ground) {}

  update(x: number, z: number) {
    for (const shop of this.shops) {
      const away = Math.hypot(shop.door[0] - x, shop.door[1] - z)
      if (shop.stand) {
        const stand = this.stands.get(shop)
        if (stand) stand.visible = away < YARD
        else if (away < YARD) this.set(shop)
        continue
      }
      const mesh = this.shown.get(shop)
      if (away > FAINT) {
        if (mesh) this.drop(shop, mesh)
      } else (mesh ?? this.draw(shop)).material.opacity = Math.min(1, (FAINT - away) / (FAINT - BOLD))
    }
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

  private draw(shop: Shop) {
    const guns = shop.goods.flatMap(({ gun }) => gun ?? []).slice(-3)
    const marks = [...new Set(guns.length > 1 ? guns : shop.goods.map(({ mark }) => mark))].slice(0, 3)
    const key = marks.join()
    if (!this.drawings.has(key)) this.drawings.set(key, chalk(marks))
    const material = new THREE.MeshBasicMaterial({ map: this.drawings.get(key), transparent: true, depthWrite: false, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, marks.length), material)
    const [x, z] = [shop.door[0] - shop.out[0] * (1.6 - PROUD), shop.door[1] - shop.out[1] * (1.6 - PROUD)]
    mesh.position.set(x, this.ground.at(...shop.door) + 1.35 + marks.length * 0.4, z)
    mesh.rotation.y = Math.atan2(shop.out[0], shop.out[1])
    this.shown.set(shop, mesh)
    this.scene.add(mesh)
    return mesh
  }

  private drop(shop: Shop, mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>) {
    this.scene.remove(mesh)
    mesh.geometry.dispose()
    mesh.material.dispose()
    this.shown.delete(shop)
  }
}

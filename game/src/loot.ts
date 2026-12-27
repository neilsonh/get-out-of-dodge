import type { Icon } from './icons'
import * as THREE from 'three'
import type { Ground, Point } from './town'

export type Loot = 'cash' | 'ammo' | 'boards' | 'maxammo' | 'instant' | 'double' | 'clear' | 'clue'

export const LOOT: Record<Loot, { label: string; icons: Icon[]; color: string; power: boolean }> = {
  cash: { label: '$100', icons: ['cash'], color: '#7fd08a', power: false },
  ammo: { label: 'Ammo', icons: ['ammo'], color: '#e5a93b', power: false },
  boards: { label: 'Barricade', icons: ['boards'], color: '#c99a5b', power: false },
  maxammo: { label: 'Max ammo', icons: ['ammo', 'ammo', 'ammo'], color: '#8dff9a', power: true },
  instant: { label: 'One-hit downs', icons: ['instant'], color: '#8dff9a', power: true },
  double: { label: 'Double money', icons: ['double', 'double'], color: '#8dff9a', power: true },
  clear: { label: 'All cops down', icons: ['cops', 'close'], color: '#8dff9a', power: true },
  clue: { label: 'Tip', icons: ['box', 'searching'], color: '#8fc4ff', power: true },
}

const LASTS = 28

interface Piece {
  kind: Loot
  at: Point
  left: number
  body: THREE.Group
}

function sign(text: string, color: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 96
  const pen = canvas.getContext('2d')!
  pen.font = '800 60px ui-sans-serif, system-ui, sans-serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.lineWidth = 10
  pen.strokeStyle = '#0b0f0c'
  pen.strokeText(text, 256, 50)
  pen.fillStyle = color
  pen.fillText(text, 256, 50)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }))
  sprite.scale.set(1.6, 0.3, 1)
  return sprite
}

export class LootPile {
  readonly pieces: Piece[] = []
  private time = 0

  constructor(private scene: THREE.Scene, private ground: Ground) {}

  drop(kind: Loot, at: Point) {
    const { label, color, power } = LOOT[kind]
    const body = new THREE.Group()
    const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: power ? 2.6 : 0.5, roughness: 0.5 })
    const crate = new THREE.Mesh(power ? new THREE.IcosahedronGeometry(0.26, 0) : new THREE.BoxGeometry(0.6, 0.42, 0.42), power ? glow : new THREE.MeshStandardMaterial({ color: '#5f4a2e', roughness: 0.9 }))
    crate.position.y = power ? 1 : 0.24
    crate.castShadow = true
    body.add(crate)
    if (!power) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.44), glow)
      strap.position.y = 0.26
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 14, 6, 1, true).translate(0, 7.4, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false }))
      body.add(strap, beam)
    }
    const name = sign(label, color)
    name.position.y = power ? 1.65 : 0.95
    body.add(name)
    body.position.set(at[0], this.ground.at(...at) + 0.12, at[1])
    this.scene.add(body)
    this.pieces.push({ kind, at, left: power ? LASTS : Infinity, body })
  }

  private remove(piece: Piece) {
    this.scene.remove(piece.body)
    piece.body.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose()
      if (node instanceof THREE.Mesh || node instanceof THREE.Sprite) {
        node.material.map?.dispose()
        node.material.dispose()
      }
    })
    this.pieces.splice(this.pieces.indexOf(piece), 1)
  }

  clearSupplies() {
    for (const piece of [...this.pieces]) if (!LOOT[piece.kind].power) this.remove(piece)
  }

  update(delta: number, x: number, z: number, wanted: (kind: Loot) => boolean = () => true): Loot[] {
    this.time += delta
    const taken: Loot[] = []
    for (const piece of [...this.pieces]) {
      piece.left -= delta
      if (LOOT[piece.kind].power) piece.body.children[0].rotation.y = this.time * 2
      piece.body.visible = piece.left > 7 || Math.floor(piece.left * 4) % 2 === 0
      const reached = Math.hypot(piece.at[0] - x, piece.at[1] - z) < 1.7 && wanted(piece.kind)
      if (reached) taken.push(piece.kind)
      if (reached || piece.left <= 0) this.remove(piece)
    }
    return taken
  }
}

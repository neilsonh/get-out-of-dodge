import * as THREE from 'three'
import type { Field } from './field'
import { GUNS, type Gun } from './goods'
import { modelGun } from './guns'
import type { Walls } from './player'
import type { Ground, Point, Road } from './town'

const SPIN = 4
const HOLD = 10
const REACH = 2.6
const [NEAR, FAR] = [30, 170]
const [WIDE, DEEP] = [1.5, 0.7]

function planks(text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 256
  const pen = canvas.getContext('2d')!
  for (let i = 0; i < 4; i++) {
    pen.fillStyle = ['#4b3420', '#543b25', '#46301d', '#50371f'][i]
    pen.fillRect(0, i * 64, 768, 64)
    for (let k = 0; k < 40; k++) {
      pen.fillStyle = `rgba(20, 10, 4, ${Math.random() * 0.25})`
      pen.fillRect(Math.random() * 700, i * 64 + Math.random() * 60, 60 + Math.random() * 300, 1 + Math.random() * 2)
    }
    pen.fillStyle = '#150c05'
    pen.fillRect(0, i * 64, 768, 4)
  }
  pen.font = '900 190px Georgia, serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillStyle = '#e8b23f'
  for (const x of text ? [150, 384, 618] : []) pen.fillText(text, x, 134)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function crate() {
  const body = new THREE.Group()
  const front = new THREE.MeshStandardMaterial({ map: planks('?'), roughness: 0.85 })
  const plain = new THREE.MeshStandardMaterial({ map: planks(''), roughness: 0.85 })
  const strap = new THREE.MeshStandardMaterial({ color: '#6c6455', roughness: 0.45, metalness: 0.7 })
  const add = (parent: THREE.Object3D, wide: number, tall: number, deep: number, x: number, y: number, z: number, material: THREE.Material | THREE.Material[]) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(wide, tall, deep), material)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
  }
  const glow = new THREE.MeshBasicMaterial({ color: '#ffd98a' })
  add(body, WIDE, 0.5, 0.05, 0, 0.3, DEEP / 2, front)
  add(body, WIDE, 0.5, 0.05, 0, 0.3, -DEEP / 2, front)
  for (const x of [-1, 1]) add(body, 0.05, 0.5, DEEP, (x * WIDE) / 2, 0.3, 0, plain)
  add(body, WIDE, 0.05, DEEP, 0, 0.08, 0, plain)
  add(body, WIDE - 0.08, 0.02, DEEP - 0.08, 0, 0.42, 0, glow)
  const lid = new THREE.Group()
  lid.position.set(0, 0.56, -DEEP / 2)
  add(lid, WIDE + 0.06, 0.09, DEEP + 0.08, 0, 0.045, DEEP / 2, plain)
  for (const x of [-0.62, 0.62]) {
    add(lid, 0.07, 0.1, DEEP + 0.1, x, 0.047, DEEP / 2, strap)
    for (const z of [-1, 1]) add(body, 0.07, 0.52, 0.02, x, 0.3, z * (DEEP / 2 + 0.028), strap)
  }
  add(lid, 0.1, 0.12, 0.03, 0, 0, DEEP + 0.05, strap)
  body.add(lid)
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.24, 60, 24, 1, true).translate(0, 30.45, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 facing;
        varying vec3 eye;
        varying float high;
        void main() {
          vec4 seen = modelViewMatrix * vec4(position, 1.0);
          facing = normalize(normalMatrix * normal);
          eye = -seen.xyz;
          high = uv.y;
          gl_Position = projectionMatrix * seen;
        }
      `,
      fragmentShader: `
        varying vec3 facing;
        varying vec3 eye;
        varying float high;
        void main() {
          float soft = pow(abs(dot(normalize(facing), normalize(eye))), 3.0);
          gl_FragColor = vec4(vec3(0.36, 0.66, 1.0), soft * 0.42 * pow(1.0 - high, 1.5));
        }
      `,
    }),
  )
  body.add(beam)
  return { body, lid }
}

export class MysteryBox {
  at: Point = [0, 0]
  state: 'shut' | 'spin' | 'offer' = 'shut'
  prize: Gun = 'thompson'
  readonly body: THREE.Group
  private lid: THREE.Group
  private left = 0
  private open = 0
  private tick = 0
  private shown = 0
  private uses = 0
  private guns: THREE.Object3D[]
  private light = new THREE.PointLight('#ffd58a', 0, 7)
  private free: (() => void)[] = []

  constructor(scene: THREE.Scene, private ground: Ground, private walls: Walls, private field: Field, private roads: Road[], private trees: Point[], from: Point) {
    const { body, lid } = crate()
    this.body = body
    this.lid = lid
    this.guns = GUNS.map((gun) => {
      const copy = modelGun(gun).body.clone()
      copy.visible = false
      copy.scale.setScalar(1.25)
      body.add(copy)
      return copy
    })
    this.light.position.set(0, 1.1, 0.3)
    body.add(this.light)
    scene.add(body)
    this.move(from)
  }

  private spots(from: Point) {
    const spots: { at: Point; turn: number }[] = []
    for (const { points, width } of this.roads) {
      points.slice(1).forEach((b, i) => {
        const a = points[i]
        const long = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (long < 1) return
        const [dx, dz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
        for (let along = 4; along < long; along += 9) {
          for (const side of [-1, 1]) {
            const off = (width / 2 + 1.5) * side
            const at: Point = [a[0] + dx * along - dz * off, a[1] + dz * along + dx * off]
            const away = Math.hypot(at[0] - from[0], at[1] - from[1])
            if (away < NEAR || away > FAR) continue
            const tight = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, z]) => this.field.solid(at[0] + x, at[1] + z))
            if (this.trees.some(([x, z]) => Math.hypot(x - at[0], z - at[1]) < 2.2)) continue
            if (!tight && this.walls.clear(...at, 1.1) && this.field.clear(at[0], at[1], a[0] + dx * along, a[1] + dz * along)) spots.push({ at, turn: Math.atan2(dz * side, -dx * side) })
          }
        }
      })
    }
    return spots
  }

  private move(from: Point) {
    const spots = this.spots(from)
    if (!spots.length) {
      this.body.visible = false
      this.at = [Infinity, Infinity]
      return
    }
    const { at, turn } = spots[Math.floor(Math.random() * spots.length)]
    this.at = at
    this.uses = 0
    this.body.position.set(at[0], this.ground.at(...at) + 0.16, at[1])
    this.body.rotation.y = turn
    for (const release of this.free) release()
    const corner = (x: number, z: number): Point => [at[0] + Math.cos(turn) * x + Math.sin(turn) * z, at[1] - Math.sin(turn) * x + Math.cos(turn) * z]
    const [w, d] = [WIDE / 2, DEEP / 2]
    const corners = [corner(-w, -d), corner(w, -d), corner(w, d), corner(-w, d)]
    this.free = corners.map((spot, i) => this.walls.add(spot, corners[(i + 1) % 4]))
  }

  near(x: number, z: number) {
    return this.body.visible && Math.hypot(this.at[0] - x, this.at[1] - z) < REACH
  }

  spin(prize: Gun) {
    this.prize = prize
    this.state = 'spin'
    this.left = SPIN
    this.tick = 0
    this.uses++
  }

  take() {
    this.state = 'shut'
    return this.prize
  }

  update(delta: number, from: Point): 'tick' | 'offer' | null {
    this.open += (Number(this.state !== 'shut') - this.open) * Math.min(1, delta * 7)
    this.lid.rotation.x = -this.open * 1.75
    this.light.intensity = this.open * 9
    let event: 'tick' | 'offer' | null = null
    this.left -= delta
    if (this.state === 'spin') {
      this.tick -= delta
      if (this.left <= 0) {
        this.state = 'offer'
        this.left = HOLD
        this.shown = GUNS.indexOf(this.prize)
        event = 'offer'
      } else if (this.tick <= 0) {
        this.tick = 0.07 + (1 - this.left / SPIN) ** 3 * 0.45
        this.shown = (this.shown + 1 + Math.floor(Math.random() * (GUNS.length - 1))) % GUNS.length
        event = 'tick'
      }
    } else if (this.state === 'offer' && this.left <= 0) this.state = 'shut'
    if (this.state === 'shut' && this.open < 0.03 && this.uses >= 3 && Math.random() < 0.4) this.move(from)
    else if (this.state === 'shut' && this.open < 0.03) this.uses = Math.min(this.uses, 2)
    const rise = this.state === 'spin' ? 1 - (this.left / SPIN) ** 2 : this.state === 'offer' ? Math.min(1, this.left / HOLD + 0.25) : 0
    this.guns.forEach((gun, i) => {
      gun.visible = this.state !== 'shut' && i === this.shown
      gun.position.set(-0.22, 0.45 + rise * 0.55, 0)
      gun.rotation.set(0, Math.PI / 2, 0)
    })
    return event
  }
}

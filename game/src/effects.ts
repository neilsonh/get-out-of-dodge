import * as THREE from 'three'
import { sounds } from './sound'
import type { Ground } from './town'

interface Puff {
  sprite: THREE.Sprite
  speed: THREE.Vector3
  left: number
  life: number
  from: number
  to: number
  strong: number
  weight: number
}

export type Brass = 'pistol' | 'rifle' | 'shell' | 'big' | 'grenade'

interface Casing {
  mesh: THREE.Object3D
  speed: THREE.Vector3
  spin: THREE.Vector3
  left: number
  rest: number
  kind: Brass | 'mag'
  landed: boolean
}

function soft(ragged: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const pen = canvas.getContext('2d')!
  const spots = ragged ? 22 : 1
  for (let i = 0; i < spots; i++) {
    const [angle, away, size] = ragged ? [Math.random() * 7, Math.random() * 28, 18 + Math.random() * 16] : [0, 0, 62]
    const [x, y] = [64 + Math.cos(angle) * away, 64 + Math.sin(angle) * away]
    const fade = pen.createRadialGradient(x, y, 0, x, y, size)
    fade.addColorStop(0, `rgba(255, 255, 255, ${ragged ? 0.22 : 1})`)
    fade.addColorStop(1, 'rgba(255, 255, 255, 0)')
    pen.fillStyle = fade
    pen.fillRect(0, 0, 128, 128)
  }
  return new THREE.CanvasTexture(canvas)
}

const random = (size: number) => (Math.random() - 0.5) * size

export class Effects {
  dim = 1
  private puffs: Puff[] = []
  private casings: Casing[] = []
  private marks: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = []
  private disc = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  private smoke = soft(true)
  private glow = soft(false)
  private brass = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.006, 0.04, 8), new THREE.MeshStandardMaterial({ color: '#c89b45', roughness: 0.35, metalness: 0.9 }))
  private shell = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.06, 10), new THREE.MeshStandardMaterial({ color: '#a32b1f', roughness: 0.5 }))

  constructor(private scene: THREE.Scene, private ground: Ground) {}

  samples() {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smoke, transparent: true, depthWrite: false }))
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0.01, 0)]), new THREE.LineBasicMaterial({ transparent: true }))
    return [puff, line, this.decal(), this.brass.clone(), this.shell.clone()]
  }

  private decal() {
    return new THREE.Mesh(this.disc, new THREE.MeshBasicMaterial({ map: this.smoke, color: '#0c0a08', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }))
  }

  puff(at: THREE.Vector3, { color = '#b9b2a6', from = 0.1, to = 0.6, life = 0.6, strong = 0.6, rise = 0.5, wild = 0.5, weight = 0, hot = false, must = false } = {}) {
    if (this.puffs.length > 260 && !must) return
    const tint = new THREE.Color(color)
    if (!hot) tint.multiplyScalar(this.dim)
    const material = new THREE.SpriteMaterial({ map: hot ? this.glow : this.smoke, color: tint, transparent: true, opacity: strong, depthWrite: false, blending: hot ? THREE.AdditiveBlending : THREE.NormalBlending, rotation: Math.random() * 6 })
    const sprite = new THREE.Sprite(material)
    sprite.position.copy(at)
    sprite.scale.setScalar(from)
    this.scene.add(sprite)
    this.puffs.push({ sprite, speed: new THREE.Vector3(random(wild), rise + random(wild * 0.5), random(wild)), left: life, life, from, to, strong, weight })
  }

  impact(at: THREE.Vector3) {
    for (let i = 0; i < 3; i++) this.puff(at, { from: 0.06, to: 0.4 + Math.random() * 0.3, life: 0.5 + Math.random() * 0.3, strong: 0.5, wild: 1.2 })
    for (let i = 0; i < 4; i++) this.puff(at, { color: '#ffc46b', from: 0.035, to: 0.01, life: 0.25, strong: 1, wild: 6, rise: 1.5, weight: 9, hot: true })
  }

  hit(at: THREE.Vector3) {
    for (let i = 0; i < 3; i++) this.puff(at, { color: '#5d1512', from: 0.05, to: 0.3, life: 0.3, strong: 0.65, wild: 1.6, rise: 0.2, weight: 2 })
  }

  muzzle(at: THREE.Vector3, ahead: THREE.Vector3, big: boolean) {
    for (let i = 0; i < (big ? 4 : 1); i++) this.puff(at.clone().addScaledVector(ahead, 0.08 + i * 0.12), { color: '#a9a6a0', from: 0.08, to: big ? 0.7 : 0.35, life: big ? 0.9 : 0.45, strong: big ? 0.32 : 0.2, wild: 0.4 })
  }

  trail(at: THREE.Vector3, rocket: boolean) {
    this.puff(at, { color: '#c9c5bd', from: rocket ? 0.12 : 0.05, to: rocket ? 0.7 : 0.25, life: rocket ? 1.1 : 0.5, strong: rocket ? 0.42 : 0.2, wild: 0.3, rise: 0.15 })
    if (rocket) this.puff(at, { color: '#ffb060', from: 0.26, to: 0.05, life: 0.09, strong: 1, wild: 0, rise: 0, hot: true })
  }

  backblast(at: THREE.Vector3, away: THREE.Vector3) {
    for (let i = 0; i < 5; i++) this.puff(at.clone().addScaledVector(away, i * 0.22), { color: '#ffb35c', from: 0.3, to: 0.9, life: 0.12, strong: 0.9, wild: 1, rise: 0, hot: true })
    for (let i = 0; i < 12; i++) this.puff(at.clone().addScaledVector(away, 0.2 + i * 0.24), { color: '#b9b3a8', from: 0.3, to: 1.4, life: 0.5 + Math.random() * 0.5, strong: 0.26, wild: 1.6, rise: 0.4 })
  }

  scorch(at: THREE.Vector3) {
    const mark = this.decal()
    mark.position.set(at.x, this.ground.at(at.x, at.z) + 0.19, at.z)
    mark.rotation.y = Math.random() * 6
    mark.scale.setScalar(4.5 + Math.random())
    this.scene.add(mark)
    this.marks.push(mark)
    if (this.marks.length < 12) return
    const old = this.marks.shift()!
    this.scene.remove(old)
    old.material.dispose()
  }

  blast(at: THREE.Vector3) {
    const low = at.clone().setY(this.ground.at(at.x, at.z) + 0.35)
    this.puff(at, { color: '#fff1cf', from: 5, to: 8, life: 0.09, strong: 1, wild: 0, rise: 0, hot: true })
    for (let i = 0; i < 13; i++) this.puff(at, { color: ['#ffc25a', '#ff7a26', '#e8481a'][i % 3], from: 0.9, to: 2.6 + Math.random() * 1.8, life: 0.3 + Math.random() * 0.34, strong: 0.75, wild: 8, rise: 3.2, hot: true })
    for (let i = 0; i < 26; i++) this.puff(at, { color: '#ffcf7d', from: 0.1, to: 0.02, life: 0.5 + Math.random() * 0.6, strong: 1, wild: 22, rise: 8, weight: 14, hot: true })
    for (let i = 0; i < 18; i++) this.puff(low, { color: '#2b2622', from: 0.1 + Math.random() * 0.16, to: 0.1, life: 1 + Math.random() * 0.5, strong: 1, wild: 11, rise: 9, weight: 16 })
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2
      this.puff(low.clone().add(new THREE.Vector3(Math.cos(angle) * 1.4, 0, Math.sin(angle) * 1.4)), { color: '#a89a84', from: 0.8, to: 3.2, life: 0.9 + Math.random() * 0.5, strong: 0.5, wild: 3, rise: 0.5 })
    }
    for (let i = 0; i < 18; i++) this.puff(at.clone().setY(at.y + (i / 18) * 1.6), { color: i % 3 ? '#35312d' : '#6b6154', from: 1, to: 3 + Math.random() * 2.4, life: 1.8 + Math.random() * 1.8, strong: 0.8, wild: 3.4, rise: 1.5 + (i / 18) * 4 })
  }

  flare(at: THREE.Vector3) {
    const high = Math.random()
    this.puff(at, { color: high > 0.5 ? '#a8382c' : '#8a2a22', from: 0.5 + high, to: 2 + high * 3.4, life: 2.6 + high, strong: 0.5, wild: 1 + high * 4, rise: 1 + high * 15, must: true })
  }

  bomb(at: THREE.Vector3) {
    this.puff(at, { color: '#fff1cf', from: 7, to: 12, life: 0.1, strong: 1, wild: 0, rise: 0, hot: true, must: true })
    for (let i = 0; i < 9; i++) this.puff(at, { color: ['#ffc25a', '#ff7a26', '#e8481a'][i % 3], from: 1.8, to: 5 + Math.random() * 3, life: 0.45 + Math.random() * 0.4, strong: 0.8, wild: 9, rise: 5, hot: true, must: true })
    for (let i = 0; i < 10; i++) this.puff(at, { color: '#2b2622', from: 0.2 + Math.random() * 0.3, to: 0.15, life: 1.2 + Math.random() * 0.6, strong: 1, wild: 14, rise: 12, weight: 16, must: true })
    for (let i = 0; i < 12; i++) this.puff(at.clone().setY(at.y + i * 0.4), { color: i % 3 ? '#35312d' : '#7d7364', from: 2, to: 6 + Math.random() * 4, life: 2.4 + Math.random() * 2, strong: 0.8, wild: 4, rise: 2 + i * 0.5, must: true })
  }

  mushroom(at: THREE.Vector3) {
    const cloud = (x: number, y: number, z: number, options: Parameters<Effects['puff']>[1]) => {
      this.puff(at.clone().add(new THREE.Vector3(x, y, z)), { wild: 5, must: true, strong: 1, ...options })
      this.puffs.at(-1)!.sprite.material.fog = false
    }
    const ring = (count: number, far: number, draw: (x: number, z: number, i: number) => void) => {
      for (let i = 0; i < count; i++) draw(Math.cos((i / count) * Math.PI * 2) * far, Math.sin((i / count) * Math.PI * 2) * far, i)
    }
    cloud(0, 90, 0, { color: '#fff0c8', from: 320, to: 620, life: 1.8, wild: 0, rise: 6, hot: true })
    for (let i = 0; i < 30; i++) cloud((i % 3 - 1) * 9, i * 6.5, 0, { color: ['#8a6a50', '#5c4a3f', '#a67a54'][i % 3], from: 60, to: 88, life: 17, rise: 7 })
    for (const [far, high, count] of [[0, 235, 4], [42, 240, 9], [82, 212, 14], [96, 190, 14]]) ring(count, far, (x, z, i) => cloud(x, high + (i % 3) * 9, z, { color: ['#d29a63', '#946f56', '#75604f'][i % 3], from: 95, to: 165, life: 18, rise: 13 }))
    ring(12, 58, (x, z) => cloud(x, 205, z, { color: '#ff8a34', from: 80, to: 150, life: 7, strong: 0.55, rise: 13, hot: true }))
    ring(22, 70, (x, z) => cloud(x, 8, z, { color: '#a08c74', from: 60, to: 150, life: 11, strong: 0.8, wild: 70, rise: 1 }))
  }

  dazzle(at: THREE.Vector3) {
    this.puff(at, { color: '#ffffff', from: 9, to: 14, life: 0.28, strong: 1, wild: 0, rise: 0, hot: true })
    for (let i = 0; i < 9; i++) this.puff(at, { color: '#d9dbdd', from: 0.5, to: 2.2, life: 1.4, strong: 0.5, wild: 3, rise: 0.8 })
  }

  eject(at: THREE.Vector3, away: THREE.Vector3, kind: Brass, pace = 1) {
    if (this.casings.length > 60) this.drop(this.casings[0])
    const mesh = (kind === 'shell' ? this.shell : this.brass).clone()
    if (kind === 'pistol') mesh.scale.set(0.9, 0.5, 0.9)
    if (kind === 'big') mesh.scale.set(1.9, 2.4, 1.9)
    if (kind === 'grenade') mesh.scale.set(2.1, 0.8, 2.1)
    mesh.position.copy(at)
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, 0)
    this.scene.add(mesh)
    this.casings.push({ mesh, speed: away.clone().multiplyScalar(1.6 + Math.random()).add(new THREE.Vector3(random(0.5), 1.8 + Math.random(), random(0.5))).multiplyScalar(pace), spin: new THREE.Vector3(14 + random(10), random(16), 0), left: 6, rest: 0.006, kind, landed: false })
  }

  discard(part: THREE.Object3D, speed: THREE.Vector3, kind: Casing['kind'] = 'mag') {
    const mesh = part.clone()
    part.updateWorldMatrix(true, false)
    const box = new THREE.Box3()
    for (const child of part.children) if (child instanceof THREE.Mesh) box.union(child.geometry.boundingBox ?? (child.geometry.computeBoundingBox(), child.geometry.boundingBox!))
    const middle = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    const holder = new THREE.Group()
    part.matrixWorld.decompose(holder.position, holder.quaternion, holder.scale)
    holder.position.copy(part.localToWorld(middle.clone()))
    mesh.position.copy(middle).negate()
    mesh.rotation.set(0, 0, 0)
    holder.add(mesh)
    this.scene.add(holder)
    this.casings.push({ mesh: holder, speed: speed.clone(), spin: new THREE.Vector3(1.5 + random(3), random(2), random(4)), left: 14, rest: kind === 'mag' ? size.x / 2 : 0.004, kind, landed: false })
  }

  private drop(casing: Casing) {
    this.scene.remove(casing.mesh)
    this.casings.splice(this.casings.indexOf(casing), 1)
  }

  update(delta: number) {
    for (const puff of [...this.puffs]) {
      puff.left -= delta
      if (puff.left <= 0) {
        this.scene.remove(puff.sprite)
        puff.sprite.material.dispose()
        this.puffs.splice(this.puffs.indexOf(puff), 1)
        continue
      }
      const share = 1 - puff.left / puff.life
      puff.speed.y -= puff.weight * delta
      puff.speed.multiplyScalar(Math.max(0, 1 - delta * (puff.weight ? 0.6 : 2.4)))
      puff.sprite.position.addScaledVector(puff.speed, delta)
      puff.sprite.scale.setScalar(puff.from + (puff.to - puff.from) * (1 - (1 - share) ** 2))
      puff.sprite.material.opacity = puff.strong * (1 - share) ** 1.3
    }
    for (const casing of [...this.casings]) {
      casing.left -= delta
      if (casing.left <= 0) {
        this.drop(casing)
        continue
      }
      const { position, rotation } = casing.mesh
      const floor = this.ground.floor(position.x, position.z) + casing.rest
      casing.speed.y -= 12 * delta
      position.addScaledVector(casing.speed, delta)
      if (position.y >= floor) {
        rotation.x += casing.spin.x * delta
        rotation.y += casing.spin.y * delta
        rotation.z += casing.spin.z * delta
        continue
      }
      position.y = floor
      const hard = -casing.speed.y
      if (!casing.landed) {
        if (casing.kind === 'mag') sounds.clatter()
        else sounds.casing(casing.kind === 'shell', Math.min(1, hard / 4))
      }
      casing.landed = true
      casing.speed.set(casing.speed.x * 0.4, hard > 1 ? hard * (casing.kind === 'mag' ? 0.12 : 0.35) : 0, casing.speed.z * 0.4)
      casing.spin.multiplyScalar(0.3)
      if (casing.kind === 'mag') rotation.set(0, rotation.y, Math.PI / 2, 'YXZ')
      else rotation.set(Math.PI / 2, 0, rotation.z)
    }
  }
}

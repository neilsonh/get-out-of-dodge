import * as THREE from 'three'
import { Forelimb, SHOULDER, mingled, palmed, raised, wristed, wristing, type Row, type Side, type Stance } from './forelimb'
import { enliven } from './flesh'
import { shifted, type Grip } from './grips'
import { leather } from './leather'
import type { Away } from './hold'
import type { Model } from './guns'
import { opened, type Page } from './page'
import { turn } from './turns'
import type { Person } from './person'

const FILES = import.meta.glob('./reach/*.bin', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const SIDES = ['L', 'R'] as const
const SLOTS = ['relaxed', 'L', 'R', 'mag', 'extended', 'taped', 'quick', 'pull', 'slap', 'round', 'lid', 'barrel']
const TWISTS = [6.4, 12, 18, 24]
const PARTING = 3
const RISEN = 0.7

const fetched = async (name: string) => {
  const url = FILES[`./reach/${name}.bin`]
  return url ? opened(await (await fetch(url)).arrayBuffer()) : null
}

export const reachable = (gun: string) => `./reach/${gun}.bin` in FILES

const scaled = (rows: ArrayLike<number>, unit: number) => Float32Array.from(rows, (value) => value / unit)

const limb = (bones: number) => new THREE.Skeleton(Array.from({ length: bones }, () => new THREE.Bone()), Array.from({ length: bones }, () => new THREE.Matrix4()))

function drawn(geometry: THREE.BufferGeometry, material: THREE.Material, bones: number) {
  const mesh = new THREE.SkinnedMesh(geometry, material)
  mesh.bindMode = THREE.DetachedBindMode
  mesh.bind(limb(bones), new THREE.Matrix4())
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  return mesh
}

const whole = (count: number) => new THREE.BufferAttribute(new Float32Array(count).fill(1), 1)

function handed({ head, part }: Page, side: Side) {
  const { units } = head
  const geometry = new THREE.BufferGeometry()
  const spots = scaled(part(`${side}spots`), units.spots)
  geometry.setAttribute('position', new THREE.BufferAttribute(spots, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(scaled(part(`${side}normals`), units.normals), 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(part(`${side}uv`), 2, true))
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(part(`${side}skin`), 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(part(`${side}weight`), 4, true))
  geometry.setAttribute('arm', whole(spots.length / 3))
  geometry.setIndex(new THREE.BufferAttribute(part(`${side}index`), 1))
  return geometry
}

function clothed({ head, part }: Page, side: Side) {
  const { units, sleeve: { blocks, fore } } = head
  const mirror = side === 'L' ? 1 : -1
  const [spots, normals] = [scaled(part('sleeve'), units.sleeve), scaled(part('sleeveNormals'), units.sleeveNormals)]
  for (let i = 2; i < spots.length; i += 3) {
    spots[i] *= mirror
    normals[i] *= mirror
  }
  const [run, shade] = [part('run'), part('shade')]
  const count = spots.length / 3
  const [uv, color, bones, weights] = [new Float32Array(count * 2), new Float32Array(count * 3), new Uint8Array(count * 4), new Float32Array(count * 4)]
  const index: number[] = []
  let [first, row] = [0, 0]
  for (const [rows, wide] of blocks) {
    for (let i = 0; i < rows; i++, row++) for (let k = 0; k < wide; k++) {
      const at = first + i * wide + k
      const far = run[row]
      uv.set([far * 0.056, (k / (wide - 1)) * 2], at * 2)
      color.fill(shade[at] / units.shade, at * 3, at * 3 + 3)
      const bend = THREE.MathUtils.smoothstep(far, fore - 9, fore + 9)
      const past = Math.max(0, TWISTS.filter((stop) => far >= stop).length - 1)
      const share = past < 3 ? THREE.MathUtils.clamp((far - TWISTS[past]) / (TWISTS[past + 1] - TWISTS[past]), 0, 1) : 0
      bones.set([past, Math.min(3, past + 1), 4, 0], at * 4)
      weights.set([(1 - share) * (1 - bend), share * (1 - bend), bend, 0], at * 4)
      if (i < rows - 1 && k < wide - 1) {
        const [a, b, c, d] = [at, at + wide, at + wide + 1, at + 1]
        index.push(...(mirror > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d]))
      }
    }
    first += rows * wide
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(spots, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4))
  geometry.setAttribute('arm', whole(count))
  geometry.setIndex(index)
  return geometry
}

function emptied(shape: THREE.BufferGeometry) {
  for (const name of Object.keys(shape.attributes)) shape.deleteAttribute(name)
  shape.setIndex(null)
  shape.dispose()
}

interface Arm {
  base: THREE.BufferGeometry
  hand: THREE.SkinnedMesh
  sleeve: THREE.SkinnedMesh
  limb: Forelimb
  stance: Stance | null
}

export interface Reaching {
  model: Model
  away: Record<Side, Away | null>
  squeeze: number
  busy: number
  camera: THREE.Camera
  slip?: Partial<Record<Side, THREE.Vector3>>
}

const slid = (held: Grip, slip?: THREE.Vector3): Grip => (slip ? { ...held, wrist: held.wrist.clone().add(slip) } : held)
const framed = (at: THREE.Vector3, turn: THREE.Quaternion) => new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, 1, 1))

export class Reach {
  readonly group = new THREE.Group()
  private page: Page | null = null
  private relaxed: Row[] = []
  private arms: Record<Side, Arm> | null = null
  private shapes = new Map<string, Record<Side, THREE.BufferGeometry>>()
  private gun: string | null = null
  private hidden: THREE.Object3D[] = []

  constructor() {
    this.group.name = 'reach'
    this.group.visible = this.group.matrixAutoUpdate = false
  }

  async load({ body, weave }: Pick<Person, 'body' | 'weave'>) {
    const worn = body.getObjectByName('sleeves') as THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined
    if (!worn || !weave) return
    const [page, skin] = await Promise.all([fetched('arms'), leather()])
    if (!page) return
    const { head } = page
    const { map, normalMap, color } = worn.material
    const cloth = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.88, side: THREE.DoubleSide, vertexColors: true })
    cloth.color = color
    enliven(cloth, { detail: weave, close: true, face: false })
    this.relaxed = Array.from({ length: 15 }, (_, i) => head.relaxed.slice(i * 3, i * 3 + 3) as Row)
    this.page = page
    this.arms = Object.fromEntries(SIDES.map((side) => {
      const hand = drawn(handed(page, side), skin, head[side].names.length)
      const sleeve = drawn(clothed(page, side), cloth, 5)
      this.group.add(hand, sleeve)
      return [side, { base: hand.geometry, hand, sleeve, limb: new Forelimb(side, head[side], { slim: head.slim, thin: head.thin, upper: head.sleeve.upper, fore: head.sleeve.fore, long: Math.max(...page.part('run')) - head.sleeve.fore }), stance: null }]
    })) as unknown as Record<Side, Arm>
    for (const side of SIDES) {
      const { hand } = this.arms[side]
      hand.geometry = this.shaped(side, null)
      hand.updateMorphTargets()
    }
    this.hidden = ['hands', 'sleeves'].flatMap((name) => body.getObjectByName(name) ?? [])
  }

  private shaped(side: Side, own: Page | null) {
    const page = this.page!
    const base = this.arms![side].base
    const shape = new THREE.BufferGeometry()
    for (const [name, value] of Object.entries(base.attributes)) shape.setAttribute(name, value)
    shape.setIndex(base.index)
    shape.morphTargetsRelative = true
    const none = new Float32Array(base.getAttribute('position').count * 3)
    const read = (kind: 'moved' | 'turned') => SLOTS.map((slot) => new THREE.BufferAttribute(slot === 'relaxed' ? scaled(page.part(`${side}${kind}`), page.head.units[kind]) : own?.head.slots[side].includes(slot) ? scaled(own.part(`${side}${slot}${kind}`), own.head.units[kind]) : none, 3))
    shape.morphAttributes.position = read('moved')
    shape.morphAttributes.normal = read('turned')
    return shape
  }

  async prepare(gun: string) {
    if (!this.arms || this.shapes.has(gun) || !reachable(gun)) return
    const own = await fetched(gun).catch(() => null)
    if (!own) return
    const L = this.shaped('L', own)
    await turn()
    this.shapes.set(gun, { L, R: this.shaped('R', own) })
  }

  free(gun: string) {
    if (this.gun === gun) this.gun = null
    for (const shape of Object.values(this.shapes.get(gun) ?? {})) emptied(shape)
    this.shapes.delete(gun)
  }

  has(gun: string, model: Model) {
    return this.shapes.has(gun) && Boolean(model.holds.L.grip && model.holds.R.grip)
  }

  rest() {
    if (!this.group.visible) return
    this.group.visible = false
    for (const mesh of this.hidden) mesh.visible = true
  }

  palm(side: Side) {
    const { wrist, turn } = this.arms![side].stance!
    return palmed(side, wrist, turn).applyMatrix4(this.group.matrix)
  }

  holding(side: Side, { wrist, turn }: Grip) {
    const stance = this.arms![side].stance!
    const [at, spin] = [new THREE.Vector3(), new THREE.Quaternion()]
    framed(stance.wrist, stance.turn).multiply(framed(wrist, turn).invert()).decompose(at, spin, new THREE.Vector3())
    return { at, turn: spin }
  }

  pose(gun: string, { model, away, squeeze, busy, camera, slip }: Reaching) {
    const { group } = this
    if (this.gun !== gun) {
      this.gun = gun
      for (const side of SIDES) {
        const { hand, limb } = this.arms![side]
        if (![...this.shapes.values()].some((shapes) => shapes[side] === hand.geometry)) emptied(hand.geometry)
        hand.geometry = this.shapes.get(gun)![side]
        hand.updateMorphTargets()
        limb.rested(model.holds[side].grip!)
      }
    }
    group.matrix.copy(model.body.matrixWorld)
    group.matrixWorldNeedsUpdate = true
    group.visible = model.body.visible
    for (const mesh of this.hidden) mesh.visible = false
    const into = model.body.matrixWorld.clone().invert()
    const view = into.clone().multiply(camera.matrixWorld)
    for (const side of SIDES) {
      const arm = this.arms![side]
      const out = side === 'L' ? 1 : -1
      const shoulder = new THREE.Vector3(-out * SHOULDER.x, SHOULDER.y, -SHOULDER.z).applyMatrix4(view)
      const stance = this.stand(side, slid(model.holds[side].grip!, slip?.[side]), away[side], into, raised(side).transformDirection(view), squeeze, busy)
      arm.stance = stance
      arm.limb.pose(stance, shoulder)
      arm.limb.bones.forEach((bone, i) => arm.hand.skeleton.bones[i].matrixWorld.copy(bone))
      arm.limb.sleeve.forEach((bone, i) => arm.sleeve.skeleton.bones[i].matrixWorld.copy(bone))
      SLOTS.forEach((slot, i) => (arm.hand.morphTargetInfluences![i] = stance.shares[slot] ?? 0))
    }
  }

  private stand(side: Side, home: Grip, away: Away | null, into: THREE.Matrix4, up: THREE.Vector3, squeeze: number, busy: number): Stance {
    const gone = away?.share ?? 0
    const at = palmed(side, home.wrist, home.turn)
    let { wrist, turn } = home
    if (away && gone > 0) {
      const there = wristed(side, away.at.clone().applyMatrix4(into), away.along.clone().transformDirection(into), away.across.clone().transformDirection(into))
      const palm = at.lerp(palmed(side, there.wrist, there.turn), gone)
      turn = home.turn.clone().slerp(there.turn, gone)
      wrist = palm.add(wrist.clone().sub(palmed(side, wrist, home.turn)).applyQuaternion(home.turn.clone().invert()).applyQuaternion(turn))
    }
    const fist = away?.fist?.tight ? shifted(away.fist) : null
    const firm = THREE.MathUtils.smoothstep(1 - gone * PARTING, 0, 1)
    const tight = Math.min(1 - firm, away?.fist?.tight ?? 0)
    const parts = [{ grip: home, share: firm, squeeze }, ...(fist ? [{ grip: fist, share: tight, squeeze: 0 }] : [])]
    const { rows, loose } = mingled(this.relaxed, parts)
    const arm = home.arm.clone().lerp(up, Math.max(gone, busy * RISEN))
    const shares: Record<string, number> = { relaxed: loose, [home.slot ?? side]: firm }
    if (fist) shares[fist.slot ?? 'mag'] = (shares[fist.slot ?? 'mag'] ?? 0) + tight
    return { wrist, turn, arm: wristing(turn, arm.normalize()), rows, shares }
  }
}

import * as THREE from 'three'
import { bring, casting } from './arsenal/forge'
import type { Field } from './field'
import { modelThrown } from './guns'
import { eased } from './hold'
import { down, during, lean, patient, PLANT, reached, spotFor, tripped, type Mine } from './mines'
import type { Person } from './person'
import type { Player, Walls } from './player'
import { send } from './ship'
import { NearRoads, type Ground, type Road } from './town'

export const CLAYMORE = 'claymore'
const SUNK = 0.014
const PROUD = 0.02
const LIVE = 0.4
const STEEP = Math.cos(0.7)
const DEEP = [1.45, 1.65]
const LEAN = 0.27
const [PALM, TAUT] = [0.08, 0.96]
const LOOKING = [0.55, 1.08]
const GRIP = new THREE.Vector3(0, 0.176, -0.018)
const UP = new THREE.Vector3(0, 1, 0)
const FOLD = [0.1, 0.72]
const WRIST = 0.75
const ASIDE = 0.42

interface Laid extends Mine {
  id: number
  body: THREE.Object3D
  age: number
}

interface Pose {
  at: THREE.Vector3
  turn: THREE.Quaternion
}

const stood = (up: THREE.Vector3, ahead: THREE.Vector3) => {
  const left = up.clone().cross(ahead).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(left, up, left.clone().cross(up)))
}

export class Claymores {
  readonly all: Laid[] = []
  readonly friends = new Map<string, THREE.Object3D>()
  onLaid: (id: number, at: THREE.Vector3, turn: THREE.Quaternion) => void = () => undefined
  private count = 0
  private coming: Promise<unknown> | null = null
  private clock = PLANT.long
  private side: 'L' | 'R' = 'L'
  private goal: (Pose & Mine) | null = null
  private level = 0
  private held = new THREE.Group()
  private streets: NearRoads

  constructor(private scene: THREE.Scene, private field: Field, private walls: Walls, private ground: Ground, private top: (x: number, z: number) => number, roads: Road[]) {
    this.streets = new NearRoads(roads, 40)
    this.held.visible = false
    scene.add(this.held)
  }

  get busy() {
    return this.goal !== null
  }

  get aside() {
    return this.goal ? down(this.clock) * ASIDE : 0
  }

  fetch() {
    this.coming ??= bring(CLAYMORE).then(async (here) => {
      if (here) await send(casting(CLAYMORE)!)
      for (const holder of [this.held, ...this.all.map(({ body }) => body), ...this.friends.values()]) this.dress(holder)
    })
  }

  private dress(holder: THREE.Object3D) {
    const root = casting(CLAYMORE)
    if (holder.userData.dressed) return
    holder.userData.dressed = Boolean(root)
    holder.clear()
    holder.add(root ? root.clone() : modelThrown(CLAYMORE))
    holder.traverse((part) => (part.castShadow = part.receiveShadow = true))
  }

  start(player: Player, side: 'L' | 'R') {
    const { x, z } = player.position
    const { field, walls } = this
    const lot = {
      solid: (px: number, pz: number) => field.solid(px, pz),
      walled: (px: number, pz: number, radius: number) => !walls.clear(px, pz, radius) || walls.beside(px, pz, radius),
      open: walls.open.bind(walls),
      street: (px: number, pz: number) => {
        const near = this.streets.nearest(px, pz)
        return near.distance < (near.road?.width ?? 0) / 2
      },
    }
    const spot = spotFor([x, z], player.yaw, lot, this.all)
    if (!spot) return false
    const up = new THREE.Vector3(...lean((px, pz) => this.ground.at(px, pz), spot.x, spot.z))
    if (up.y < STEEP) return false
    const at = new THREE.Vector3(spot.x, this.ground.at(spot.x, spot.z) + this.top(spot.x, spot.z), spot.z).addScaledVector(up, -SUNK)
    this.goal = { ...spot, y: at.y, at, turn: stood(up, new THREE.Vector3(spot.way[0], 0, spot.way[1])) }
    this.clock = 0
    this.side = side
    this.level = player.pitch
    this.fetch()
    this.dress(this.held)
    player.still = true
    return true
  }

  step(delta: number, player: Player): 'touch' | 'set' | null {
    for (const mine of this.all) mine.age += delta
    if (!this.goal) return null
    const before = this.clock
    this.clock += delta
    const low = down(this.clock)
    player.deep = low * DEEP[Number(player.eyes > 0.5)]
    player.lean = low * LEAN
    player.pitch = this.level + (LOOKING[Number(player.eyes > 0.5)] - this.level) * low
    if (this.clock >= PLANT.long) {
      this.goal = null
      this.held.visible = player.still = false
      player.deep = player.lean = 0
      return null
    }
    if (before < PLANT.touch && this.clock >= PLANT.touch) return 'touch'
    if (before >= PLANT.set || this.clock < PLANT.set) return null
    const { at, turn, x, y, z, way } = this.goal
    const body = new THREE.Group()
    body.position.copy(at)
    body.quaternion.copy(turn)
    this.dress(body)
    this.scene.add(body)
    this.all.push({ id: ++this.count, x, y, z, way, body, age: 0 })
    this.onLaid(this.count, at, turn)
    return 'set'
  }

  show(name: string, at: THREE.Vector3, turn: THREE.Quaternion) {
    const body = new THREE.Group()
    body.position.copy(at)
    body.quaternion.copy(turn)
    this.friends.set(name, body)
    this.fetch()
    this.dress(body)
    this.scene.add(body)
  }

  clear(name: string) {
    this.friends.get(name)?.removeFromParent()
    this.friends.delete(name)
  }

  private pose(person: Person, player: Player, camera: THREE.Camera, ahead: THREE.Vector3, left: THREE.Vector3): Pose {
    const { goal, clock, side } = this
    const out = side === 'L' ? 1 : -1
    const look = camera.getWorldDirection(new THREE.Vector3())
    const beside = UP.clone().cross(look).normalize()
    const over = look.clone().cross(beside)
    const shoulder = person.shoulder(side, new THREE.Vector3())
    const spot = (body: number[], eye: number[]) => shoulder.clone().addScaledVector(ahead, body[0]).addScaledVector(left, out * body[1]).addScaledVector(UP, body[2])
      .lerp(camera.position.clone().addScaledVector(look, eye[0]).addScaledVector(beside, out * eye[1]).addScaledVector(over, eye[2]), player.eyes)
    const raised = during(clock, 0.04, 0.42)
    const [along, fall] = [during(clock, 0.36, 0.86), during(clock, 0.46, PLANT.touch)]
    const from = spot([0.2, 0.08, -0.62], [0.24, 0.16, -0.62]).lerp(spot([0.34, -0.06, -0.42], [0.42, 0.075, -0.25]), raised)
    const { at, turn } = goal!
    const press = PROUD * (1 - during(clock, PLANT.touch + 0.02, PLANT.set))
    const to = at.clone().addScaledVector(UP.clone().applyQuaternion(turn), press)
    const tilted = turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.3 * raised - 0.5 * (1 - raised)))
    return { at: new THREE.Vector3(from.x + (to.x - from.x) * along, from.y + (to.y - from.y) * fall, from.z + (to.z - from.z) * along), turn: tilted.slerp(turn, during(clock, 0.4, 0.88)) }
  }

  bend(person: Person, player: Player, camera: THREE.Camera, ahead: THREE.Vector3, left: THREE.Vector3) {
    const { at, along, share } = this.reach(person, player, camera, ahead, left)
    const gap = at.addScaledVector(along, -PALM).sub(person.shoulder(this.side, new THREE.Vector3()))
    const short = gap.length() - person.span(this.side) * TAUT
    if (short > 0) person.nudge(gap.normalize().multiplyScalar(short * share))
  }

  reach(person: Person, player: Player, camera: THREE.Camera, ahead: THREE.Vector3, left: THREE.Vector3) {
    const { at, turn } = this.pose(person, player, camera, ahead, left)
    const gone = during(this.clock, PLANT.let, PLANT.long - 0.1)
    const palm = GRIP.clone().applyQuaternion(turn).add(at).addScaledVector(UP, gone * 0.24).addScaledVector(ahead, -gone * 0.16)
    const along = new THREE.Vector3(0, -FOLD[0] - (FOLD[1] - FOLD[0]) * during(this.clock, 0.4, 0.86), 1).normalize().applyQuaternion(turn)
    const across = new THREE.Vector3(this.side === 'L' ? -1 : 1, 0, 0).applyQuaternion(turn)
    return { at: palm, along, across, share: reached(this.clock) }
  }

  private stretch(person: Person, player: Player, camera: THREE.Camera, ahead: THREE.Vector3, left: THREE.Vector3) {
    const { at, along, across, share } = this.reach(person, player, camera, ahead, left)
    const { side } = this
    const free = side === 'L' ? 'R' : 'L'
    const placed = (name: string) => {
      const bone = person.bone(name)
      return { bone, at: bone.getWorldPosition(new THREE.Vector3()), turn: bone.getWorldQuaternion(new THREE.Quaternion()) }
    }
    const turned = ({ bone }: { bone: THREE.Object3D }, turn: THREE.Quaternion) => {
      bone.quaternion.copy(bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turn))
      bone.updateWorldMatrix(false, true)
    }
    const palm = new THREE.Vector3()
    const [hand, other] = [placed(`${side}Hand`), placed(`${free}Hand`)]
    const wrist = hand.at.clone().lerp(at.clone().addScaledVector(along, -PALM), share)
    const gap = wrist.clone().sub(person.shoulder(side, new THREE.Vector3()))
    const short = gap.length() - person.span(side) * TAUT
    if (short > 0.002) {
      person.nudge(gap.normalize().multiplyScalar(short))
      person.grasp(free, other.at, ahead.clone().multiplyScalar(-1).addScaledVector(left, free === 'L' ? 0.5 : -0.5).addScaledVector(UP, -0.2))
      turned(other, other.turn)
    }
    const elbow = left.clone().multiplyScalar(side === 'L' ? 0.7 : -0.7).addScaledVector(UP, -1)
    const way = along.clone()
    for (let i = 0; i < 4; i++) {
      person.grasp(side, wrist.copy(hand.at).lerp(palm.copy(at).addScaledVector(way, -PALM), share), elbow)
      way.copy(eased(person.forearm(side), along, WRIST))
    }
    person.orient(side, way, across.addScaledVector(way, -across.dot(way)).normalize())
    turned(hand, hand.turn.slerp(placed(`${side}Hand`).turn, share))
  }

  hold(person: Person, player: Player, camera: THREE.Camera) {
    const { ahead, left } = person.chest()
    const { at, turn } = this.pose(person, player, camera, ahead, left)
    const share = reached(this.clock)
    const loose = during(this.clock, PLANT.set, PLANT.let + 0.14)
    this.stretch(person, player, camera, ahead, left)
    const fingers = [1, 2, 3, 4].flatMap((finger) => ['', '1', '2'].map((joint) => person.bone(`${this.side}Finger${finger}${joint}`))).map((bone) => [bone, bone.quaternion.clone()] as const)
    person.curl(this.side, 0.78 - 0.55 * loose, undefined, 0.13)
    for (const [bone, was] of fingers) bone.quaternion.slerpQuaternions(was, bone.quaternion.clone(), share)
    this.held.visible = this.clock < PLANT.set
    if (!this.held.visible) return
    const adrift = person.palm(this.side).sub(GRIP.clone().applyQuaternion(turn).add(at)).multiplyScalar(1 - during(this.clock, 0.6, PLANT.touch))
    this.held.position.copy(at).add(adrift)
    this.held.quaternion.copy(turn)
  }

  sprung(cops: { standing: boolean; tail?: object | null; position: THREE.Vector3 }[]) {
    const { field } = this
    const train = cops.filter((cop) => cop.standing && cop.tail).map(({ position }) => position)
    const gone = this.all.filter((mine) => mine.age > LIVE && cops.some((cop) => cop.standing && tripped(mine, cop.position, ([ax, az], [bx, bz]) => field.clear(ax, az, bx, bz)) && !(cop.tail && patient(mine, train))))
    for (const mine of gone) {
      this.scene.remove(mine.body)
      this.all.splice(this.all.indexOf(mine), 1)
    }
    return gone
  }
}

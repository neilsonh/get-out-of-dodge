import * as THREE from 'three'
import { path } from './game'
import { Gait } from './gait'
import type { Gun } from './goods'
import { isOdd } from './oddments'
import type { Model } from './guns'
import { hold } from './hold'
import { readSelf, type Self } from './hunt'
import type { Party } from './party'
import type { Move, Person } from './person'
import type { Pose } from './pose'
import type { Ground } from './town'

const LAID = 0.27
const THIGHS = ['LThigh', 'RThigh']
const UP = new THREE.Vector3(0, 1, 0)
const paced = (speed: number): Move => (speed > 6.5 ? 'sprint' : speed > 2.8 ? 'run' : speed > 0.3 ? 'walk' : 'idle')
const around = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

class Friend {
  readonly group = new THREE.Group()
  private gait = new Gait()
  private yaw: number | null = null
  private pitch = 0
  private squat = 0
  private armed = 0
  private sighted = 0
  private gun: { from: THREE.Object3D | undefined; name: string; model: Model } | null = null

  constructor(private person: Person, private blades: Record<string, THREE.Object3D>, private scene: THREE.Scene, private ground: Ground, private gunOf: (gun: string) => Model | null) {
    person.gait = this.gait
    this.gait.floor = (x, z) => ground.floor(x, z)
    this.group.rotation.order = 'YXZ'
    this.group.add(person.body)
    this.group.visible = false
    for (const blade of Object.values(blades)) person.wield(blade)
    scene.add(this.group)
  }

  hide() {
    this.group.visible = false
    this.yaw = null
    if (this.gun) this.gun.model.body.visible = false
  }

  private carry(name: string | null) {
    const model = name && !isOdd(name as Gun) ? this.gunOf(name) : null
    const from = model?.body.children[0]
    if (this.gun && (this.gun.name !== name || this.gun.from !== from)) {
      this.scene.remove(this.gun.model.body)
      this.gun = null
    }
    if (!name || !model) return null
    if (!this.gun) {
      const body = model.body.clone()
      this.scene.add(body)
      this.gun = { from, name, model: { ...model, body } }
    }
    this.gun.model.body.visible = true
    return this.gun.model
  }

  dress(self: Self) {
    return this.person.appear(self.guise)
  }

  update(delta: number, at: Pose, self: Self, perched = false) {
    const { person, group, gait } = this
    for (const name of THIGHS) person.bone(name).scale.setScalar(1)
    group.visible = true
    group.position.set(at.x, at.y, at.z)
    group.rotation.set(0, at.facing, 0)
    const quick = Math.min(1, delta * 18)
    this.yaw = this.yaw === null ? self.yaw : this.yaw + around(self.yaw - this.yaw) * quick
    this.pitch += (self.pitch - this.pitch) * quick
    this.squat += (Number(self.low) - this.squat) * Math.min(1, delta * 12)
    const gun = this.carry(self.alive ? self.gun : null)
    const swinging = self.swing > 0
    const armed = gun !== null && self.armed && !swinging
    this.armed += (Number(armed) - this.armed) * Math.min(1, delta * 14)
    this.sighted += (Number(self.sighted) - this.sighted) * Math.min(1, delta * 14)
    const blade = Object.hasOwn(this.blades, self.melee) ? self.melee : 'bat'
    for (const [name, item] of Object.entries(this.blades)) item.visible = self.alive && (gun === null || swinging) && name === blade
    if (!self.alive) return this.lie(delta)
    const move = paced(at.speed)
    person.lapse = delta
    person.update(delta, move, move === 'idle' ? undefined : at.speed)
    const aim = this.yaw + Math.PI
    const locked = move !== 'sprint' && (self.armed || self.sighted)
    gait.update(delta, {
      x: self.vx,
      z: self.vz,
      facing: at.facing,
      grounded: perched || at.y <= this.ground.floor(at.x, at.z) + 0.1,
      fall: 0,
      squat: this.squat,
      aim,
      locked,
      pitch: locked ? Math.min(0.9, Math.max(-0.7, this.pitch)) : 0.05,
      calm: 1 - 0.5 * this.armed,
      eyes: 0,
      y: at.y,
      going: move !== 'idle',
    })
    const slash = path(self.swing)
    const across = swinging ? slash.across : 0
    person.stand({ aim: gait.aim, pitch: gait.pitch, armed: this.armed, guard: Number(swinging), slash: across, hips: across, lunge: swinging ? Math.sin(Math.PI * self.swing) : 0, sighted: this.armed * this.sighted, squat: gait.squat, wide: Number(move === 'idle'), shove: 0, dip: 0, lean: 0, breath: 0 })
    group.updateWorldMatrix(true, true)
    person.ready()
    const ahead = new THREE.Vector3(Math.sin(gait.aim), 0, Math.cos(gait.aim))
    const left = new THREE.Vector3(ahead.z, 0, -ahead.x)
    const base = person.shoulder('R', new THREE.Vector3())
    if (gun && !swinging) this.point(gun, base, ahead, left, move === 'sprint')
    if (perched) for (const name of THIGHS) person.bone(name).scale.setScalar(0.001)
    if (!swinging || perched) return
    const { out, high, elbow } = slash
    const hand = base.addScaledVector(ahead, 0.27 + out * 0.3).addScaledVector(left, 0.07 + across * 0.34).addScaledVector(UP, -0.17 + high * 0.26)
    person.grasp('R', hand, left.clone().multiplyScalar(-0.7 - elbow * 0.5).addScaledVector(UP, elbow * 1.15 - 1).addScaledVector(ahead, elbow * 0.2 - 0.3))
  }

  private point(model: Model, base: THREE.Vector3, ahead: THREE.Vector3, left: THREE.Vector3, rushing: boolean) {
    const { person, pitch } = this
    const { long, butt } = model
    const ready = this.sighted
    const ray = new THREE.Vector3(-Math.sin(this.yaw!) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(this.yaw!) * Math.cos(pitch))
    const calm = ahead.clone().addScaledVector(UP, long ? -0.42 : -0.3).addScaledVector(left, long ? 0.3 : 0.12).normalize()
    const port = ahead.clone().multiplyScalar(0.5).addScaledVector(left, 0.75).addScaledVector(UP, long ? 0.42 : 0.1).normalize()
    const toward = rushing ? port : calm.lerp(ray, ready).normalize()
    const shouldered = base.clone().addScaledVector(ahead, 0.1).addScaledVector(left, 0.02).addScaledVector(toward, butt).addScaledVector(UP, long ? 0.045 * ready : 0)
    const pushed = person.bone('Head').getWorldPosition(new THREE.Vector3()).addScaledVector(ray, 0.53).addScaledVector(UP, -0.11).addScaledVector(left, -0.02)
    const tucked = base.clone().addScaledVector(ahead, 0.36).addScaledVector(left, 0.13).addScaledVector(UP, -0.25)
    const across = base.clone().addScaledVector(ahead, 0.24).addScaledVector(left, 0.06).addScaledVector(UP, -0.27)
    hold(person, model, { at: rushing ? across : long ? shouldered : tucked.lerp(pushed, ready), toward })
  }

  private lie(delta: number) {
    const { person, group } = this
    person.update(delta, 'idle')
    group.rotation.x = -Math.PI / 2
    group.position.y += LAID
    group.updateWorldMatrix(true, true)
    person.crumple(1)
  }
}

export class Friends {
  private people: Friend[]
  onGuise: (friend: number) => void = () => undefined
  onLean: (seat: number, out: boolean) => void = () => undefined
  sill: (seat: number) => THREE.Vector3 | null = () => null

  constructor(scene: THREE.Scene, people: Person[], private party: Party, ground: Ground, blades: () => Record<string, THREE.Object3D>, gunOf: (gun: string) => Model | null) {
    this.people = people.map((person) => new Friend(person, blades(), scene, ground, gunOf))
  }

  private person(seat: number) {
    const others = Array.from({ length: this.people.length + 1 }, (_, one) => one).filter((one) => one !== this.party.seat)
    return this.people[others.indexOf(seat)]
  }

  update(delta: number, now: number) {
    const shown = new Set<Friend>()
    for (const [seat, track] of this.party.tracks) {
      const [friend, pose, self] = [this.person(seat), track.at(now), readSelf(this.party.selves.get(seat))]
      if (!friend || !pose) continue
      if (friend.dress(self)) this.onGuise(this.people.indexOf(friend))
      const sill = self.riding && self.out && self.alive ? this.sill(seat) : null
      this.onLean(seat, sill !== null)
      if (self.driving && !sill) continue
      shown.add(friend)
      friend.update(delta, sill ? { x: sill.x, y: sill.y, z: sill.z, facing: self.yaw + Math.PI, speed: 0 } : pose, self, sill !== null)
    }
    for (const friend of this.people) if (!shown.has(friend)) friend.hide()
  }
}

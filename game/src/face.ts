import * as THREE from 'three'

export type Mood = 'effort' | 'pain' | 'strain'
export type Feeling = Record<Mood, number>
type Way = [out: number, up: number, ahead: number]
interface Look {
  jaw: number
  shut: number
  moves: Record<string, Way>
}

const PAIRED = ['EyeBlinkTop', 'EyeBlinkBottom', 'InnerEyebrow', 'OuterEyebrow', 'Cheek', 'Caninus', 'Upperlip', 'MouthCorner', 'MouthBottom']
const SINGLE = ['MiddleEyebrow', 'UpperLip', 'BottomLip', 'Nose']
export const LIDS: Record<string, Way> = { EyeBlinkTop: [0, -1.16, 0.1], EyeBlinkBottom: [0, 0.36, -0.03] }
export const LOOKS: Record<Mood, Look> = {
  effort: {
    jaw: 0.012,
    shut: 0.34,
    moves: { InnerEyebrow: [-0.4, -0.78, 0.16], OuterEyebrow: [-0.08, -0.12, 0], MiddleEyebrow: [0, -0.66, 0.16], Cheek: [0.06, 0.4, 0.16], Caninus: [0.12, 0.36, 0.08], Upperlip: [0.1, 0.34, 0], UpperLip: [0, 0.26, 0], MouthCorner: [0.5, 0.1, -0.3], MouthBottom: [0.18, -0.36, 0], BottomLip: [0, -0.32, 0], Nose: [0, 0.12, 0] },
  },
  pain: {
    jaw: 0.075,
    shut: 1,
    moves: { InnerEyebrow: [-0.48, -0.95, 0.2], OuterEyebrow: [-0.08, -0.5, 0], MiddleEyebrow: [0, -0.8, 0.2], EyeBlinkBottom: [0, 0.14, 0], Cheek: [0.08, 0.62, 0.24], Caninus: [0.14, 0.44, 0.08], Upperlip: [0.1, 0.36, 0], UpperLip: [0, 0.28, 0], MouthCorner: [0.55, 0.06, -0.32], MouthBottom: [0.16, -0.18, 0], BottomLip: [0, -0.14, 0], Nose: [0, 0.16, 0] },
  },
  strain: {
    jaw: 0.055,
    shut: 0.16,
    moves: { InnerEyebrow: [-0.18, -0.36, 0.08], MiddleEyebrow: [0, -0.3, 0.08], Cheek: [0, 0.14, 0.04], Caninus: [0.04, 0.12, 0], MouthCorner: [0.16, -0.05, -0.1], BottomLip: [0, -0.06, 0] },
  },
}
const MOODS = Object.keys(LOOKS) as Mood[]
const RATES: Record<Mood, [up: number, down: number]> = { effort: [16, 5], pain: [26, 3.2], strain: [1.6, 0.9] }
const [SHUT, OPEN] = [0.07, 0.15]
const [WIDE, HIGH, NOTICE] = [0.42, 0.26, 0.07]
const PANT = 2.1

const way3 = new THREE.Vector3()
const near = (value: number, most: number) => Math.max(-most, Math.min(most, value))
const soft = (share: number) => share * share * (3 - 2 * share)

export class Mien {
  readonly felt: Feeling = { effort: 0, pain: 0, strain: 0 }
  blink = 0
  pant = 0
  readonly gaze = { yaw: 0, pitch: 0 }
  private held = { yaw: 0, pitch: 0 }
  private wander = { yaw: 0, pitch: 0 }
  private rest = 2
  private stare = 1
  private lid = SHUT + OPEN
  private breath = 0
  private chance: () => number

  constructor(chance: () => number = Math.random) {
    this.chance = chance
  }

  step(delta: number, feeling: Feeling, look: { yaw: number; pitch: number }) {
    const { felt, gaze, held, wander, chance } = this
    for (const mood of MOODS) felt[mood] += (feeling[mood] - felt[mood]) * (1 - Math.exp(-delta * RATES[mood][feeling[mood] > felt[mood] ? 0 : 1]))
    this.breath += delta * PANT
    this.pant = felt.strain * (0.55 + 0.45 * Math.sin(this.breath * Math.PI * 2))

    this.stare -= delta
    if (this.stare <= 0) {
      this.stare = 0.5 + chance() * 2
      wander.yaw = (chance() - 0.5) * 0.11
      wander.pitch = (chance() - 0.5) * 0.05
    }
    const goal = { yaw: near(look.yaw + wander.yaw, WIDE), pitch: near(look.pitch + wander.pitch, HIGH) }
    const off = Math.hypot(goal.yaw - held.yaw, goal.pitch - held.pitch)
    if (off > NOTICE) Object.assign(held, goal)
    if (off > 0.3) this.rest = Math.min(this.rest, chance() < 0.5 ? 0 : this.rest)
    const quick = 1 - Math.exp(-delta * 48)
    gaze.yaw += (held.yaw - gaze.yaw) * quick
    gaze.pitch += (held.pitch - gaze.pitch) * quick

    this.lid += delta
    this.rest -= delta
    if (this.rest <= 0) {
      this.rest = 2 + chance() * 3.6
      this.lid = 0
    }
    this.blink = this.lid < SHUT ? soft(this.lid / SHUT) : soft(Math.max(0, 1 - (this.lid - SHUT) / OPEN))
  }

  get shut() {
    const { effort, pain, strain } = this.felt
    const squint = 1 - (1 - effort * LOOKS.effort.shut) * (1 - Math.min(1, pain * 1.6) * LOOKS.pain.shut) * (1 - strain * LOOKS.strain.shut)
    return Math.max(this.blink, squint)
  }

  get jaw() {
    const { effort, pain } = this.felt
    return Math.max(effort * LOOKS.effort.jaw, pain * LOOKS.pain.jaw, this.pant * LOOKS.strain.jaw)
  }

  move(part: string, into: THREE.Vector3) {
    into.set(0, 0, 0)
    if (LIDS[part]) into.fromArray(LIDS[part]).multiplyScalar(this.shut)
    if (part === 'EyeBlinkTop') into.y -= this.gaze.pitch * 1.1 * (1 - this.shut)
    for (const mood of MOODS) {
      const way = LOOKS[mood].moves[part]
      if (way) into.addScaledVector(way3.fromArray(way), this.felt[mood])
    }
    return into
  }
}

const shift = new THREE.Vector3()
const facing = new THREE.Vector3()
const turn = new THREE.Quaternion()
const back = new THREE.Quaternion()
const angle = new THREE.Euler(0, 0, 0, 'YXZ')

interface Part {
  bone: THREE.Object3D
  name: string
  side: number
  spot: THREE.Vector3
  into: THREE.Quaternion
}

export class Visage {
  readonly mien = new Mien()
  private parts: Part[]
  private eyes: { bone: THREE.Object3D; rest: THREE.Quaternion; into: THREE.Quaternion }[]
  private jaw: { bone: THREE.Object3D; rest: THREE.Quaternion; into: THREE.Quaternion }
  private skull: THREE.Object3D
  private level: THREE.Quaternion

  constructor(bone: (name: string) => THREE.Object3D, skeleton: THREE.Skeleton, idle: THREE.AnimationClip) {
    const first = (node: THREE.Object3D, kind: 'position' | 'quaternion') => idle.tracks.find(({ name }) => name === `${node.name}.${kind}`)?.values
    const into = (node: THREE.Object3D) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(skeleton.boneInverses[skeleton.bones.indexOf(node.parent as THREE.Bone)]))
    const turned = (name: string) => {
      const node = bone(name)
      return { bone: node, rest: new THREE.Quaternion().fromArray(first(node, 'quaternion') ?? node.quaternion.toArray()), into: into(node) }
    }
    const names = [...PAIRED.flatMap((name) => [[`L${name}`, name, 1], [`R${name}`, name, -1]] as const), ...SINGLE.map((name) => [`M${name}`, name, 0] as const)]
    this.parts = names.map(([full, name, side]) => {
      const node = bone(full)
      return { bone: node, name, side, spot: new THREE.Vector3().fromArray(first(node, 'position') ?? node.position.toArray()), into: into(node) }
    })
    this.eyes = ['LEye', 'REye'].map(turned)
    this.jaw = turned('MJaw')
    this.skull = bone('Head')
    this.level = into(bone('LEye'))
  }

  show(delta: number, feeling: Feeling, toward: THREE.Vector3) {
    const { mien, skull, level } = this
    skull.getWorldQuaternion(turn).multiply(level).invert()
    facing.copy(toward).applyQuaternion(turn)
    mien.step(delta, feeling, { yaw: Math.atan2(facing.x, facing.z), pitch: Math.atan2(-facing.y, Math.hypot(facing.x, facing.z)) })
    for (const { bone, name, side, spot, into } of this.parts) {
      mien.move(name, shift)
      shift.x *= side
      bone.position.copy(spot).add(shift.applyQuaternion(into))
    }
    const set = ({ bone, rest, into }: (typeof this.eyes)[number], pitch: number, yaw: number) => {
      turn.setFromEuler(angle.set(pitch, yaw, 0))
      bone.quaternion.copy(into).multiply(turn).multiply(back.copy(into).invert()).multiply(rest)
    }
    for (const eye of this.eyes) set(eye, mien.gaze.pitch, mien.gaze.yaw)
    set(this.jaw, mien.jaw, 0)
  }
}

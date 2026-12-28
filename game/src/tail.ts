import * as THREE from 'three'

const RADII = [2.1, 2.1, 1.5]
const SHARES = [0.55, 0.27, 0.18]
const [STIFF, DAMP, STEP] = [90, 6, 1 / 120]
const [MOST, SIDEWAYS, HANG, RUSH] = [1.2, 0.75, 0.95, 7]
const SOFT = 2 * 2.2 ** 2

const down = new THREE.Vector3()
const pull = new THREE.Vector3()
const now = new THREE.Vector3()
const one = new THREE.Vector3()
const turn = new THREE.Quaternion()
const tilt = new THREE.Quaternion()
const bent = new THREE.Euler()
const head = new THREE.Matrix4()

export interface Patch {
  at: THREE.Vector3
  out: THREE.Vector3
}

export function above(spot: THREE.Vector3, cloth: Patch[]) {
  let near = Infinity
  for (const { at } of cloth) near = Math.min(near, at.distanceToSquared(spot))
  let [sum, share] = [0, 0]
  for (const { at, out } of cloth) {
    const weight = Math.exp((near - at.distanceToSquared(spot)) / SOFT)
    if (weight < 0.01) continue
    sum += weight * ((spot.x - at.x) * out.x + (spot.y - at.y) * out.y + (spot.z - at.z) * out.z)
    share += weight
  }
  return share ? sum / share : Infinity
}

export class Tail {
  private angle = { x: 0, z: 0 }
  private speed = { x: 0, z: 0 }
  private shown = { x: 0, z: 0 }
  private at: THREE.Vector3 | null = null
  private pace = new THREE.Vector3()
  private push = new THREE.Vector3()
  private rest: { x: number; z: number }
  private points: THREE.Vector3[]

  constructor(points: THREE.Vector3[]) {
    this.points = points
    const way = points[3].clone().sub(points[0])
    this.rest = { x: Math.atan2(-way.z, -way.y), z: Math.atan2(way.x, -way.y) }
  }

  private clearance(x: number, z: number, cloth: Patch[]) {
    const { points } = this
    now.copy(points[0])
    let least = Infinity
    let bend = 0
    for (let i = 0; i < 3; i++) {
      bend += SHARES[i]
      one.copy(points[i + 1]).sub(points[i]).applyQuaternion(tilt.setFromEuler(bent.set(x * bend, 0, z * bend)))
      for (const share of [0.5, 1]) {
        pull.copy(now).addScaledVector(one, share)
        const radius = (i ? RADII[i - 1] : 1.2) * (1 - share) + RADII[i] * share
        least = Math.min(least, above(pull, cloth) - radius)
      }
      now.add(one)
    }
    return least
  }

  private clear(x: number, z: number, cloth: Patch[]) {
    if (this.clearance(x, z, cloth) >= 0) return x
    let [low, high] = [x, x]
    while (high < MOST) {
      low = high
      high = Math.min(MOST, high + 0.08)
      if (this.clearance(high, z, cloth) >= 0) break
    }
    for (let i = 0; i < 12; i++) {
      const middle = (low + high) / 2
      if (this.clearance(middle, z, cloth) >= 0) high = middle
      else low = middle
    }
    return high
  }

  swing(delta: number, skull: THREE.Matrix4, cloth: Patch[]) {
    if (!(delta > 0)) return this.shown
    delta = Math.min(delta, 0.05)
    const scale = head.copy(skull).getMaxScaleOnAxis()
    const spot = this.points[2].clone().applyMatrix4(skull)
    const moved = this.at ? pull.copy(spot).sub(this.at).divideScalar(delta) : pull.set(0, 0, 0)
    const jumped = !this.at || moved.length() * delta > 0.5
    if (jumped) moved.copy(this.pace)
    one.copy(moved).sub(this.pace).divideScalar(delta).clampLength(0, 18)
    this.push.lerp(one, 1 - Math.exp(-delta * 14))
    this.pace.copy(moved)
    this.at = spot
    turn.setFromRotationMatrix(head.scale(one.setScalar(1 / scale))).invert()
    down.set(0, -9.8, 0).sub(this.push).applyQuaternion(turn).normalize()
    const deep = Math.max(0.2, -down.y)
    const goal = { x: (Math.atan2(-down.z, deep) - this.rest.x) * HANG, z: (Math.atan2(down.x, deep) - this.rest.z) * HANG }
    const { angle, speed, shown } = this
    const steps = Math.max(1, Math.round(delta / STEP))
    for (let i = 0; i < steps; i++) {
      for (const axis of ['x', 'z'] as const) {
        speed[axis] += ((goal[axis] - angle[axis]) * STIFF - speed[axis] * DAMP) * (delta / steps)
        angle[axis] += speed[axis] * (delta / steps)
      }
    }
    if (Math.abs(angle.z) > SIDEWAYS) [angle.z, speed.z] = [Math.sign(angle.z) * SIDEWAYS, 0]
    if (Math.abs(angle.x) > MOST) [angle.x, speed.x] = [Math.sign(angle.x) * MOST, 0]
    const free = this.clear(angle.x, angle.z, cloth)
    if (free > angle.x) [angle.x, speed.x] = [free, Math.max(0, speed.x)]
    for (const axis of ['x', 'z'] as const) shown[axis] += jumped ? angle[axis] - shown[axis] : THREE.MathUtils.clamp(angle[axis] - shown[axis], -RUSH * delta, RUSH * delta)
    return shown
  }
}

export function hung(geometry: THREE.BufferGeometry) {
  const [position, trait] = ['position', 'color'].map((name) => geometry.getAttribute(name) as THREE.BufferAttribute)
  const { count } = position
  const [index, weight] = [new Uint16Array(count * 4), new Float32Array(count * 4)]
  const points = [0.02, 1 / 3, 2 / 3, 1].map((want) => {
    const near = Array.from({ length: count }, (_, i) => i).filter((i) => trait.getZ(i) > 0 && Math.abs(trait.getZ(i) - want) < 0.06)
    return near.reduce((sum, i) => sum.add(new THREE.Vector3().fromBufferAttribute(position, i)), new THREE.Vector3()).divideScalar(Math.max(1, near.length))
  })
  for (let i = 0; i < count; i++) {
    const far = trait.getZ(i)
    const held = [1, THREE.MathUtils.smoothstep(far, 0, 0.22), THREE.MathUtils.smoothstep(far, 0.22, 0.5), THREE.MathUtils.smoothstep(far, 0.5, 0.85), 0]
    for (let k = 0; k < 4; k++) [index[i * 4 + k], weight[i * 4 + k]] = [k, held[k] - held[k + 1]]
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)).setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
  return points
}

export function patches({ geometry }: THREE.SkinnedMesh) {
  const [position, normal] = ['position', 'normal'].map((name) => geometry.getAttribute(name))
  const [at, out] = [new THREE.Vector3(), new THREE.Vector3()]
  const held: { i: number; at: THREE.Vector3; out: THREE.Vector3 }[] = []
  for (let i = 0; i < position.count; i++) {
    at.fromBufferAttribute(position, i)
    if (at.y < 128 || Math.abs(at.x) > 21 || at.z > 3) continue
    out.fromBufferAttribute(normal, i)
    if (out.x * at.x + out.z * (at.z + 1) + out.y * 6 < 2 || held.some((one) => one.at.distanceToSquared(at) < 9)) continue
    held.push({ i, at: at.clone(), out: out.clone().normalize() })
  }
  return held
}

export function tied(points: THREE.Vector3[], bone: THREE.Bone, inverse: THREE.Matrix4, coat: THREE.SkinnedMesh) {
  const tail = new Tail(points)
  const rest = new THREE.Quaternion()
  const links = [0, 1, 2].map((i) => {
    const link = new THREE.Bone()
    link.name = `tail${i}`
    if (i) link.position.copy(points[i]).sub(points[i - 1])
    else inverse.clone().multiply(new THREE.Matrix4().makeTranslation(points[0])).decompose(link.position, rest, link.scale)
    return link
  })
  links[0].quaternion.copy(rest)
  bone.add(links[0])
  links[0].add(links[1])
  links[1].add(links[2])
  const skeleton = new THREE.Skeleton([bone, ...links], [inverse.clone(), ...[0, 1, 2].map((i) => new THREE.Matrix4().makeTranslation(points[i].clone().negate()))])
  const [skull, over, free] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()]
  let root: THREE.Object3D = bone
  while ((root.parent as THREE.Bone | null)?.isBone) root = root.parent!
  const rested = () => patches(coat).map((patch) => ({ ...patch, moved: { at: new THREE.Vector3(), out: new THREE.Vector3() } }))
  let [worn, held] = [coat.geometry, rested()]
  const swing = (delta: number) => {
    if (!(delta > 0)) return
    if (coat.geometry !== worn) [worn, held] = [coat.geometry, rested()]
    root.updateWorldMatrix(true, true)
    skull.multiplyMatrices(bone.matrixWorld, inverse)
    over.copy(coat.bindMatrixInverse).invert().premultiply(free.copy(skull).invert())
    held.forEach(({ i, at, out, moved: patch }) => {
      coat.applyBoneTransform(i, patch.at.copy(at)).applyMatrix4(over)
      coat.applyBoneTransform(i, patch.out.copy(at).add(out)).applyMatrix4(over).sub(patch.at).normalize()
    })
    const { x, z } = tail.swing(delta, skull, held.map(({ moved }) => moved))
    links.forEach((link, i) => {
      link.quaternion.setFromEuler(bent.set(x * SHARES[i], 0, z * SHARES[i]))
      if (!i) link.quaternion.premultiply(rest)
    })
  }
  return { skeleton, swing }
}

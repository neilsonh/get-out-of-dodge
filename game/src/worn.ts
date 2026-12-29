import * as THREE from 'three'

const COVERED = /^[LR](Hand|Finger\d+|Twist2)$/
const HALF = /Mid$/
const MOST = 1.35

const tidy = (name: string) => name.replace(/[^A-Za-z0-9]/g, '').replace('Bip01', '')

export interface Pair {
  geometry: THREE.BufferGeometry
  bones: string[]
  material: THREE.MeshStandardMaterial
  bend: number
  rest?: number[]
  girt?: number
}

const NAMES = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'] as const

function balanced(geometry: THREE.BufferGeometry) {
  const weights = geometry.getAttribute('skinWeight') as THREE.BufferAttribute
  for (let i = 0; i < weights.count; i++) {
    const total = [0, 1, 2, 3].reduce((sum, k) => sum + weights.getComponent(i, k), 0)
    for (let k = 0; k < 4; k++) weights.setComponent(i, k, weights.getComponent(i, k) / total)
  }
  return geometry
}

function whole({ geometry: from, material }: THREE.Mesh, bones: string[]): Pair {
  const geometry = new THREE.BufferGeometry()
  for (const name of NAMES) {
    const part = from.getAttribute(name) as THREE.BufferAttribute
    const values = new (name === 'skinIndex' ? Uint16Array : Float32Array)(part.count * part.itemSize)
    for (let i = 0; i < part.count; i++) for (let k = 0; k < part.itemSize; k++) values[i * part.itemSize + k] = part.getComponent(i, k)
    geometry.setAttribute(name, new THREE.BufferAttribute(values, part.itemSize))
  }
  const trait = from.getAttribute('color')
  if (trait) geometry.setAttribute('trait', trait)
  geometry.setIndex(from.index!.clone())
  return { bend: 0, geometry: balanced(geometry), bones, material: material as THREE.MeshStandardMaterial }
}

export function paired(scene: THREE.Object3D): Pair {
  const lone = ['hair', 'cap', 'shades'].map((name) => scene.getObjectByName(name) as THREE.Mesh | undefined).find((mesh) => mesh?.geometry)
  if (lone) return { bend: 0, geometry: lone.geometry, bones: [], material: lone.material as THREE.MeshStandardMaterial }
  const bones: string[] = scene.getObjectByName('root')?.userData.bones ?? []
  const body = scene.getObjectByName('body') as THREE.Mesh | undefined
  if (bones.length && body?.geometry) return { ...whole(body, bones), rest: scene.getObjectByName('root')?.userData.rest, girt: scene.getObjectByName('root')?.userData.girt }
  const halves = ['L', 'R'].map((side) => scene.getObjectByName(side) as THREE.Mesh | undefined)
  if (!bones.length || halves.some((half) => !half?.geometry)) throw new Error('No hands')
  const join = (name: string, [a, b]: THREE.BufferAttribute[]) => {
    const size = a.itemSize
    const values = new (name === 'skinIndex' ? Uint16Array : Float32Array)((a.count + b.count) * size)
    for (const [from, part, shift] of [[0, a, 0], [a.count, b, name === 'skinIndex' ? bones.length : 0]] as const) {
      for (let i = 0; i < part.count; i++) for (let k = 0; k < size; k++) values[(from + i) * size + k] = part.getComponent(i, k) + shift
    }
    return new THREE.BufferAttribute(values, size)
  }
  const [left, right] = halves.map((half) => half!.geometry)
  const geometry = new THREE.BufferGeometry()
  for (const name of NAMES) {
    geometry.setAttribute(name, join(name, [left, right].map((one) => one.getAttribute(name) as THREE.BufferAttribute)))
  }
  const count = left.getAttribute('position').count
  geometry.setIndex([...left.index!.array, ...[...right.index!.array].map((i) => i + count)])
  balanced(geometry)
  const folded = ['L', 'R'].map((side) => (scene.getObjectByName(`${side}Bent`) as THREE.Mesh | undefined)?.geometry)
  if (folded.every(Boolean)) {
    geometry.morphTargetsRelative = true
    for (const name of ['position', 'normal'] as const) {
      const whole = join(name, folded.map((one) => one!.getAttribute(name) as THREE.BufferAttribute))
      geometry.morphAttributes[name] = [0, 1].map((side) => {
        const moved = new Float32Array(whole.array.length)
        const [from, to] = side ? [count * 3, moved.length] : [0, count * 3]
        for (let i = from; i < to; i++) moved[i] = whole.array[i] - geometry.getAttribute(name).array[i]
        return new THREE.BufferAttribute(moved, 3)
      })
    }
  }
  return { bend: scene.getObjectByName('root')?.userData.bend ?? 0, geometry, bones: ['L', 'R'].flatMap((side) => bones.map((bone) => side + bone)), material: halves[0]!.material as THREE.MeshStandardMaterial }
}

export function rigged(names: string[], skeleton: THREE.Skeleton) {
  const at = new Map(skeleton.bones.map((bone, i) => [tidy(bone.name), i]))
  names = names.map((name) => (at.has(name.replace(HALF, '')) ? name : at.has(name.slice(1)) ? name.slice(1) : name))
  const missing = names.filter((name) => !at.has(name.replace(HALF, '')))
  if (missing.length) throw new Error(`No ${missing.join(', ')}`)
  const whole = names.map((name) => at.get(name.replace(HALF, ''))!)
  const inverses = whole.map((i) => skeleton.boneInverses[i].clone())
  const bones = names.map((name, i) => {
    if (!HALF.test(name)) return skeleton.bones[whole[i]]
    const half = new THREE.Bone()
    half.name = name
    return half
  })
  const halves = names.flatMap((name, i) => {
    if (!HALF.test(name)) return []
    const bone = skeleton.bones[whole[i]]
    const parent = skeleton.bones.indexOf(bone.parent as THREE.Bone)
    const rest = new THREE.Quaternion()
    skeleton.boneInverses[parent].clone().multiply(inverses[i].clone().invert()).decompose(new THREE.Vector3(), rest, new THREE.Vector3())
    return [{ half: bones[i], bone, rest }]
  })
  const own = new THREE.Skeleton(bones, inverses)
  const plain = own.update
  const local = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  own.update = function () {
    for (const { half, bone, rest } of halves) {
      turn.slerpQuaternions(rest, bone.quaternion, 0.5)
      half.matrixWorld.multiplyMatrices(bone.parent!.matrixWorld, local.compose(bone.position, turn, bone.scale))
    }
    plain.call(this)
  }
  return own
}

export function refitted(from: THREE.SkinnedMesh, skeleton: THREE.Skeleton) {
  const mesh = new THREE.SkinnedMesh(from.geometry, from.material)
  mesh.name = from.name
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.position.copy(from.position)
  mesh.quaternion.copy(from.quaternion)
  mesh.scale.copy(from.scale)
  mesh.bind(rigged(from.skeleton.bones.map(({ name }) => (HALF.test(name) ? name : tidy(name))), skeleton), new THREE.Matrix4())
  return mesh
}

export function hidden({ geometry, skeleton }: THREE.SkinnedMesh) {
  const skin = skeleton.bones.map(({ name }) => COVERED.test(tidy(name)))
  const [bones, weights] = ['skinIndex', 'skinWeight'].map((name) => geometry.getAttribute(name) as THREE.BufferAttribute)
  const held = Array.from({ length: bones.count }, (_, i) => [0, 1, 2, 3].reduce((sum, k) => sum + (skin[bones.getComponent(i, k)] ? weights.getComponent(i, k) : 0), 0) > 0.5)
  const { index } = geometry
  const at = (i: number) => index?.getX(i) ?? i
  const gone = new Set<number>()
  for (let i = 0; i < (index ?? bones).count; i += 3) if ([0, 1, 2].every((k) => held[at(i + k)])) gone.add(i)
  return gone
}

export function bending(mesh: THREE.SkinnedMesh, most: number) {
  const { skeleton } = mesh
  const at = new Map(skeleton.bones.map((bone, i) => [tidy(bone.name), i]))
  const sides = ['L', 'R'].map((side) => {
    const [upper, fore] = ['UpperArm', 'Forearm'].map((name) => at.get(side + name)!)
    const rest = new THREE.Quaternion()
    skeleton.boneInverses[upper].clone().multiply(skeleton.boneInverses[fore].clone().invert()).decompose(new THREE.Vector3(), rest, new THREE.Vector3())
    return { bone: skeleton.bones[fore], rest }
  })
  const plain = skeleton.update
  const bends = mesh.morphTargetInfluences!
  skeleton.update = function () {
    sides.forEach(({ bone, rest }, i) => (bends[i] = Math.min(MOST, rest.angleTo(bone.quaternion) / most)))
    plain.call(this)
  }
  return bends
}

const HANGING = 0.35
const RAISED = 1.35
const STOOPED = 0.7
const SEATED = 1.5

export function flexing(skeleton: THREE.Skeleton) {
  const at = new Map(skeleton.bones.map((bone) => [tidy(bone.name), bone]))
  const [pelvis, spine, neck] = ['Pelvis', 'Spine2', 'Neck'].map((name) => at.get(name)!)
  const limbs = ['LUpperArm', 'RUpperArm', 'LThigh', 'RThigh'].map((name) => at.get(name)!)
  const ends = limbs.map((bone, i) => bone.children.find((child) => tidy(child.name) === ['LForearm', 'RForearm', 'LCalf', 'RCalf'][i])!)
  const bends = new THREE.Vector3()
  const [low, middle, high, way, up] = Array.from({ length: 5 }, () => new THREE.Vector3())
  const plain = skeleton.update
  const share = (angle: number, from: number, to: number) => THREE.MathUtils.clamp((angle - from) / (to - from), 0, 1)
  skeleton.update = function () {
    low.setFromMatrixPosition(pelvis.matrixWorld)
    middle.setFromMatrixPosition(spine.matrixWorld)
    high.setFromMatrixPosition(neck.matrixWorld)
    const [left, right, near, far] = limbs.map((limb, i) => {
      way.setFromMatrixPosition(ends[i].matrixWorld).sub(up.setFromMatrixPosition(limb.matrixWorld))
      return Math.PI - way.angleTo(i < 2 ? up.copy(high).sub(middle) : up.copy(middle).sub(low))
    })
    const stoop = way.copy(high).sub(middle).angleTo(up.copy(middle).sub(low))
    bends.set(share(left, HANGING, RAISED), share(right, HANGING, RAISED), Math.min(1, share(stoop, 0.1, STOOPED) + share(Math.max(near, far), 0.3, SEATED)))
    plain.call(this)
  }
  return bends
}

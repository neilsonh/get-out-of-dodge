import * as THREE from 'three'

type Part = 'Elbow' | 'Knee' | 'Shoulder' | 'Twist1' | 'Twist2'

const HELPERS: { part: Part; under: string; like: string }[] = [
  { part: 'Elbow', under: 'UpperArm', like: 'Forearm' },
  { part: 'Knee', under: 'Thigh', like: 'Calf' },
  { part: 'Shoulder', under: 'Clavicle', like: 'UpperArm' },
  { part: 'Twist1', under: 'Forearm', like: 'Forearm' },
  { part: 'Twist2', under: 'Forearm', like: 'Forearm' },
]
const POINT = { Elbow: 1.1, Knee: 0.8 }

export function twist(turn: THREE.Quaternion) {
  const angle = 2 * Math.atan2(turn.x, turn.w)
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

export function share(weights: Map<string, number>, fore: number, upper: number) {
  const out = new Map(weights)
  const move = (from: string, to: string, amount: number) => {
    if (amount <= 0) return
    out.set(from, (out.get(from) ?? 0) - amount)
    out.set(to, (out.get(to) ?? 0) + amount)
  }
  const fold = (top: string, low: string, joint: string) => {
    const both = Math.min(out.get(top) ?? 0, out.get(low) ?? 0)
    move(top, joint, both)
    move(low, joint, both)
  }
  fold('UpperArm', 'Forearm', 'Elbow')
  fold('Thigh', 'Calf', 'Knee')
  const arm = out.get('Forearm') ?? 0
  const along = Math.min(1, Math.max(0, (fore - 0.12) / 0.8)) * 2
  const [first, second] = [along <= 1 ? along : 2 - along, Math.max(0, along - 1)]
  move('Forearm', 'Twist1', arm * first)
  move('Forearm', 'Twist2', arm * second)
  move('UpperArm', 'Shoulder', (out.get('UpperArm') ?? 0) * Math.min(1, Math.max(0, 1 - upper * 1.5)))
  return new Map([...out].filter(([, weight]) => weight > 1e-4))
}

const tidy = (name: string) => name.replace(/[^A-Za-z0-9]/g, '').replace('Bip01', '')

export function articulate(mesh: THREE.SkinnedMesh) {
  const { skeleton, geometry } = mesh
  const bones = [...skeleton.bones]
  const inverses = skeleton.boneInverses.map((matrix) => matrix.clone())
  const at = new Map(bones.map((bone, i) => [tidy(bone.name), i]))
  for (const side of ['L', 'R']) {
    for (const { part, under, like } of HELPERS) {
      const helper = new THREE.Bone()
      helper.name = `Bip01${side}${part}`
      bones[at.get(side + under)!].add(helper)
      at.set(side + part, bones.length)
      bones.push(helper)
      inverses.push(inverses[at.get(side + like)!].clone())
    }
  }
  const names = [...at.keys()]
  const [position, index, weight] = ['position', 'skinIndex', 'skinWeight'].map((name) => geometry.getAttribute(name) as THREE.BufferAttribute)
  const spot = new THREE.Vector3()
  const depth = (name: string, end: string, i: number) => {
    spot.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(inverses[at.get(name)!])
    return spot.x / bones[at.get(end)!].position.x
  }
  for (let i = 0; i < position.count; i++) {
    const own = [0, 1, 2, 3].map((k) => [names[index.getComponent(i, k)], weight.getComponent(i, k)] as const).filter(([, amount]) => amount > 0)
    const side = own.map(([name]) => /^([LR])(UpperArm|Forearm|Thigh|Calf)$/.exec(name)?.[1]).find(Boolean)
    if (!side) continue
    const local = new Map(own.map(([name, amount]) => [name.startsWith(side) ? name.slice(1) : `*${name}`, amount]))
    const top = [...share(local, depth(`${side}Forearm`, `${side}Hand`, i), depth(`${side}UpperArm`, `${side}Forearm`, i))].sort((a, b) => b[1] - a[1]).slice(0, 4)
    const total = top.reduce((sum, [, amount]) => sum + amount, 0)
    for (let k = 0; k < 4; k++) {
      const [name, amount] = top[k] ?? [null, 0]
      index.setComponent(i, k, name ? at.get(name.startsWith('*') ? name.slice(1) : side + name)! : 0)
      weight.setComponent(i, k, amount / total)
    }
  }
  mesh.bind(new THREE.Skeleton(bones, inverses), mesh.bindMatrix)
}

export function flex(mesh: THREE.SkinnedMesh) {
  const { skeleton } = mesh
  const at = new Map(skeleton.bones.map((bone, i) => [tidy(bone.name), i]))
  if (!at.has('LElbow')) return
  const bone = (name: string) => skeleton.bones[at.get(name)!]
  const rest = (parent: string, child: string) => {
    const turn = new THREE.Quaternion()
    const local = skeleton.boneInverses[at.get(parent)!].clone().multiply(skeleton.boneInverses[at.get(child)!].clone().invert())
    local.decompose(new THREE.Vector3(), turn, new THREE.Vector3())
    return turn
  }
  const sides = ['L', 'R'].map((side) => ({ side, fore: rest(`${side}UpperArm`, `${side}Forearm`), calf: rest(`${side}Thigh`, `${side}Calf`), upper: rest(`${side}Clavicle`, `${side}UpperArm`), hand: rest(`${side}Forearm`, `${side}Hand`) }))
  const X = new THREE.Vector3(1, 0, 0)
  const turn = new THREE.Quaternion()
  const place = (name: string) => {
    const helper = bone(name)
    helper.updateMatrix()
    helper.matrixWorld.multiplyMatrices(helper.parent!.matrixWorld, helper.matrix)
  }
  const plain = skeleton.update
  skeleton.update = function () {
    for (const { side, fore, calf, upper, hand } of sides) {
      for (const [part, low, start] of [['Elbow', 'Forearm', fore], ['Knee', 'Calf', calf]] as const) {
        const [helper, from] = [bone(side + part), bone(side + low)]
        helper.quaternion.slerpQuaternions(start, from.quaternion, 0.5)
        helper.position.copy(from.position)
        helper.position.y += Math.sin(Math.min(Math.PI, start.angleTo(from.quaternion)) / 2) * POINT[part]
        place(side + part)
      }
      const arm = bone(`${side}UpperArm`)
      const rolled = twist(turn.copy(upper).invert().multiply(arm.quaternion))
      bone(`${side}Shoulder`).quaternion.copy(arm.quaternion).multiply(turn.setFromAxisAngle(X, -rolled * 0.6))
      bone(`${side}Shoulder`).position.copy(arm.position)
      place(`${side}Shoulder`)
      const wrist = twist(turn.copy(bone(`${side}Hand`).quaternion).multiply(hand.clone().invert()))
      bone(`${side}Twist1`).quaternion.setFromAxisAngle(X, wrist * 0.45)
      bone(`${side}Twist2`).quaternion.setFromAxisAngle(X, wrist * 0.9)
      place(`${side}Twist1`)
      place(`${side}Twist2`)
    }
    plain.call(this)
  }
}

import * as THREE from 'three'

const SKIN = /^[LR](Hand|Finger\d+|Twist2)$/
const ROUNDS = 5
const TIPS = [2.75, 2.35, 2.45, 2.35, 1.95]

const tidy = (name: string) => name.replace(/[^A-Za-z0-9]/g, '').replace('Bip01', '')

interface Shape {
  spots: THREE.Vector3[]
  faces: [number, number, number][]
}

function neighbors({ spots, faces }: Shape) {
  const near = spots.map(() => new Set<number>())
  const edges = new Map<string, number[]>()
  for (const face of faces) for (let k = 0; k < 3; k++) {
    const [a, b, c] = [face[k], face[(k + 1) % 3], face[(k + 2) % 3]]
    near[a].add(b)
    near[b].add(a)
    const name = a < b ? `${a}|${b}` : `${b}|${a}`
    edges.set(name, [...(edges.get(name) ?? []), c])
  }
  const rim = new Set([...edges].filter(([, across]) => across.length !== 2).flatMap(([name]) => name.split('|').map(Number)))
  return { near, edges, rim }
}

export function relax(shape: Shape, rounds: number) {
  const { near, rim } = neighbors(shape)
  for (let round = 0; round < rounds * 2; round++) {
    const share = round % 2 ? -0.53 : 0.5
    const moved = shape.spots.map((spot, i) => {
      if (rim.has(i) || !near[i].size) return spot
      const middle = new THREE.Vector3()
      for (const other of near[i]) middle.add(shape.spots[other])
      return spot.clone().lerp(middle.divideScalar(near[i].size), share)
    })
    shape.spots = moved
  }
  return shape
}

export function divide({ spots, faces }: Shape) {
  const { near, edges, rim } = neighbors({ spots, faces })
  const out = spots.map((spot, i) => {
    const count = near[i].size
    if (rim.has(i) || !count) return spot.clone()
    const share = count > 3 ? 3 / (8 * count) : 3 / 16
    const sum = spot.clone().multiplyScalar(1 - count * share)
    for (const other of near[i]) sum.addScaledVector(spots[other], share)
    return sum
  })
  const halves = new Map<string, number>()
  for (const [name, across] of edges) {
    const [a, b] = name.split('|').map((i) => spots[Number(i)])
    const middle = a.clone().add(b)
    if (across.length === 2) middle.multiplyScalar(0.375).addScaledVector(spots[across[0]], 0.125).addScaledVector(spots[across[1]], 0.125)
    else middle.multiplyScalar(0.5)
    halves.set(name, out.push(middle) - 1)
  }
  const half = (a: number, b: number) => halves.get(a < b ? `${a}|${b}` : `${b}|${a}`)!
  return { spots: out, faces: faces.map(([a, b, c]) => [a, b, c, half(a, b), half(b, c), half(c, a)] as const) }
}

export function refine(mesh: THREE.SkinnedMesh) {
  const { geometry, skeleton } = mesh
  const names = skeleton.bones.map(({ name }) => tidy(name))
  const get = (name: string) => geometry.getAttribute(name) as THREE.BufferAttribute
  const [position, uv, skinIndex, skinWeight] = ['position', 'uv', 'skinIndex', 'skinWeight'].map(get)
  const index = geometry.index!
  const weigh = (i: number, test: RegExp) => [0, 1, 2, 3].reduce((sum, k) => sum + (test.test(names[skinIndex.getComponent(i, k)]) ? skinWeight.getComponent(i, k) : 0), 0)
  const skin = Array.from({ length: position.count }, (_, i) => weigh(i, SKIN) > 0.5)

  const known = new Map<string, number>()
  const shape: Shape = { spots: [], faces: [] }
  const owners: number[] = []
  const own = (i: number) => {
    const name = [position.getX(i), position.getY(i), position.getZ(i)].map((far) => Math.round(far * 500)).join()
    if (!known.has(name)) {
      known.set(name, shape.spots.push(new THREE.Vector3().fromBufferAttribute(position, i)) - 1)
      owners.push(i)
    }
    return known.get(name)!
  }
  const corners: [number, number, number][] = []
  const groups = geometry.groups.map(({ start, count, materialIndex }) => {
    const [plain, first] = [[] as number[], corners.length]
    for (let i = start; i < start + count; i += 3) {
      const triple = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as [number, number, number]
      const face = triple.map(own) as [number, number, number]
      if (triple.every((corner) => skin[corner]) && new Set(face).size === 3) {
        corners.push(triple)
        shape.faces.push(face)
      } else plain.push(...triple)
    }
    return { plain, first, last: corners.length, materialIndex }
  })
  blunt(shape.spots, owners, mesh, names)
  const { spots, faces } = divide(relax(shape, ROUNDS))
  const facing = spots.map(() => new THREE.Vector3())
  const [ab, ac] = [new THREE.Vector3(), new THREE.Vector3()]
  const pieces = faces.map(([a, b, c, d, e, f]) => [[a, d, f], [d, b, e], [f, e, c], [d, e, f]])
  for (const [a, b, c] of pieces.flat()) {
    ab.subVectors(spots[b], spots[a]).cross(ac.subVectors(spots[c], spots[a]))
    for (const spot of [a, b, c]) facing[spot].add(ab)
  }
  for (const side of facing) side.normalize()

  const total = position.count + faces.length * 12
  const out = { position: new Float32Array(total * 3), normal: new Float32Array(total * 3), uv: new Float32Array(total * 2), skinIndex: new Uint16Array(total * 4), skinWeight: new Float32Array(total * 4) }
  for (const [name, values] of Object.entries(out)) values.set(get(name).array)
  let next = position.count
  const put = (spot: number, i: number, j: number) => {
    spots[spot].toArray(out.position, next * 3)
    facing[spot].toArray(out.normal, next * 3)
    out.uv.set([(uv.getX(i) + uv.getX(j)) / 2, (uv.getY(i) + uv.getY(j)) / 2], next * 2)
    const weights = new Map<number, number>()
    for (const from of [i, j]) for (let k = 0; k < 4; k++) weights.set(skinIndex.getComponent(from, k), (weights.get(skinIndex.getComponent(from, k)) ?? 0) + skinWeight.getComponent(from, k))
    const top = [...weights].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 4)
    const sum = top.reduce((all, [, weight]) => all + weight, 0) || 1
    top.forEach(([bone, weight], k) => {
      out.skinIndex[next * 4 + k] = bone
      out.skinWeight[next * 4 + k] = weight / sum
    })
    return next++
  }
  const fine = faces.map(([a, b, c, d, e, f], i) => {
    const [x, y, z] = corners[i]
    const [p, q, r] = [[a, x, x], [b, y, y], [c, z, z]] as const
    const [s, t, u] = [[d, x, y], [e, y, z], [f, z, x]] as const
    return [p, s, u, s, q, t, u, t, r, s, t, u].map((corner) => put(...corner))
  })
  const slim = new THREE.BufferGeometry()
  slim.setAttribute('position', new THREE.BufferAttribute(out.position, 3))
  slim.setAttribute('normal', new THREE.BufferAttribute(out.normal, 3))
  slim.setAttribute('uv', new THREE.BufferAttribute(out.uv, 2))
  slim.setAttribute('skinIndex', new THREE.BufferAttribute(out.skinIndex, 4))
  slim.setAttribute('skinWeight', new THREE.BufferAttribute(out.skinWeight, 4))
  const order: number[] = []
  for (const { plain, first, last, materialIndex } of groups) {
    const from = order.length
    for (const list of [plain, ...fine.slice(first, last)]) for (const i of list) order.push(i)
    if (order.length > from) slim.addGroup(from, order.length - from, materialIndex)
  }
  slim.setIndex(order)
  return measured(slim, mesh, names)
}

function blunt(spots: THREE.Vector3[], owners: number[], { geometry, skeleton, bindMatrix }: THREE.SkinnedMesh, names: string[]) {
  const [skinIndex, skinWeight] = ['skinIndex', 'skinWeight'].map((name) => geometry.getAttribute(name) as THREE.BufferAttribute)
  for (const side of ['L', 'R']) for (let digit = 0; digit < 5; digit++) {
    const bone = names.indexOf(`${side}Finger${digit}2`)
    const into = skeleton.boneInverses[bone].clone().multiply(bindMatrix)
    const back = into.clone().invert()
    const mine = spots.flatMap((spot, i) => ([0, 1, 2, 3].some((k) => skinIndex.getComponent(owners[i], k) === bone && skinWeight.getComponent(owners[i], k) > 0.3) ? [{ spot, at: spot.clone().applyMatrix4(into) }] : []))
    const long = Math.max(...mine.map(({ at }) => at.x))
    const ring = (x: number) => {
      const near = mine.filter(({ at }) => Math.abs(at.x - x) < long * 0.14)
      const middle = near.reduce((sum, { at }) => sum.add(at), new THREE.Vector3()).divideScalar(near.length || 1)
      return { middle, far: near.reduce((sum, { at }) => sum + Math.hypot(at.y - middle.y, at.z - middle.z), 0) / (near.length || 1) }
    }
    const full = ring(long * 0.4).far
    const rounded = mine.map(({ spot, at }) => {
      const past = (at.x / long - 0.4) / 0.6
      if (past <= 0 || past > 0.97) return { spot, at }
      const { middle, far } = ring(at.x)
      const grow = Math.min(1.45, Math.max(1, (full * (1 - past ** 2.8) ** (1 / 2.8)) / (far || full)))
      return { spot, at: new THREE.Vector3(at.x, middle.y + (at.y - middle.y) * grow, middle.z + (at.z - middle.z) * grow) }
    })
    for (const { spot, at } of rounded) spot.copy(at.applyMatrix4(back))
  }
}

function measured(geometry: THREE.BufferGeometry, mesh: THREE.SkinnedMesh, names: string[]) {
  const { skeleton, bindMatrix } = mesh
  const [position, skinIndex, skinWeight] = ['position', 'skinIndex', 'skinWeight'].map((name) => geometry.getAttribute(name) as THREE.BufferAttribute)
  const inverse = names.map((_, i) => skeleton.boneInverses[i].clone().multiply(bindMatrix))
  const long = (name: string) => skeleton.bones[names.indexOf(name)].position.x
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute
  const [side, palm, nail, finger] = [new Float32Array(position.count * 3), new Float32Array(position.count * 3), new Float32Array(position.count * 3), new Float32Array(position.count * 4)]
  const at = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    const held = [0, 1, 2, 3].map((k) => [names[skinIndex.getComponent(i, k)], skinWeight.getComponent(i, k)] as const).filter(([, weight]) => weight > 0)
    const hand = held.map(([name]) => SKIN.exec(name)?.[0][0]).find(Boolean)
    if (!hand) continue
    at.fromBufferAttribute(position, i).applyMatrix4(inverse[names.indexOf(`${hand}Hand`)])
    palm.set([at.x, at.y, hand === 'L' ? at.z : -at.z], i * 3)
    at.fromBufferAttribute(normal, i).transformDirection(inverse[names.indexOf(`${hand}Hand`)])
    side.set([at.x, at.y, hand === 'L' ? at.z : -at.z], i * 3)
    const shares = [0, 0, 0, 0, 0]
    for (const [name, weight] of held) {
      const digit = /Finger(\d)/.exec(name)
      if (digit) shares[Number(digit[1])] += weight
    }
    const most = Math.max(...shares)
    const digit = most > 0 ? shares.indexOf(most) : at.x > 5 ? [0, 1, 2, 3, 4].slice(1).sort((a, b) => Math.abs(palm[i * 3 + 2] + 4.4 - a * 2.1) - Math.abs(palm[i * 3 + 2] + 4.4 - b * 2.1))[0] : 2
    at.fromBufferAttribute(position, i).applyMatrix4(inverse[names.indexOf(`${hand}Finger${digit}2`)])
    nail.set([at.x, at.y, hand === 'L' ? at.z : -at.z], i * 3)
    finger.set([long(`${hand}Finger${digit}2`), long(`${hand}Finger${digit}1`), TIPS[digit], digit ? shares.reduce((sum, share) => sum + share, 0) : -shares[0]], i * 4)
  }
  geometry.setAttribute('side', new THREE.BufferAttribute(side, 3))
  geometry.setAttribute('palm', new THREE.BufferAttribute(palm, 3))
  geometry.setAttribute('nail', new THREE.BufferAttribute(nail, 3))
  geometry.setAttribute('finger', new THREE.BufferAttribute(finger, 4))
  return geometry
}

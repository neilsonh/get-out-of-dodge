import * as THREE from 'three'

const WELD = 1e3

function key(at: THREE.BufferAttribute, i: number) {
  return `${Math.round(at.getX(i) * WELD)},${Math.round(at.getY(i) * WELD)},${Math.round(at.getZ(i) * WELD)}`
}

export function smooth(source: THREE.BufferGeometry, strength = 0.75) {
  const flat = source.index ? source.toNonIndexed() : source
  const get = (name: string) => flat.getAttribute(name) as THREE.BufferAttribute
  const [position, normal, uv, skinIndex, skinWeight] = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].map(get)
  const count = position.count
  const shared = new Map<string, THREE.Vector3>()
  const keys = Array.from({ length: count }, (_, i) => key(position, i))
  const side = new THREE.Vector3()
  keys.forEach((name, i) => {
    side.fromBufferAttribute(normal, i)
    const sum = shared.get(name)
    if (sum) sum.add(side)
    else shared.set(name, side.clone())
  })
  for (const sum of shared.values()) sum.normalize()

  const out = { position: new Float32Array(count * 12), normal: new Float32Array(count * 12), uv: new Float32Array(count * 8), skinIndex: new Uint16Array(count * 16), skinWeight: new Float32Array(count * 16) }
  let next = 0
  const point = new THREE.Vector3()
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()]
  const corner = (i: number) => {
    out.position.set([position.getX(i), position.getY(i), position.getZ(i)], next * 3)
    out.normal.set([normal.getX(i), normal.getY(i), normal.getZ(i)], next * 3)
    out.uv.set([uv.getX(i), uv.getY(i)], next * 2)
    for (let k = 0; k < 4; k++) {
      out.skinIndex[next * 4 + k] = skinIndex.getComponent(i, k)
      out.skinWeight[next * 4 + k] = skinWeight.getComponent(i, k)
    }
    next++
  }
  const middle = (i: number, j: number) => {
    a.fromBufferAttribute(position, i)
    b.fromBufferAttribute(position, j)
    point.copy(a).add(b).multiplyScalar(0.5)
    const [from, to] = [shared.get(keys[i])!, shared.get(keys[j])!]
    const [rise, fall] = [side.copy(point).sub(a).dot(from), side.copy(point).sub(b).dot(to)]
    point.addScaledVector(from, (-rise * strength) / 2).addScaledVector(to, (-fall * strength) / 2)
    out.position.set([point.x, point.y, point.z], next * 3)
    side.fromBufferAttribute(normal, i).add(a.fromBufferAttribute(normal, j)).normalize()
    out.normal.set([side.x, side.y, side.z], next * 3)
    out.uv.set([(uv.getX(i) + uv.getX(j)) / 2, (uv.getY(i) + uv.getY(j)) / 2], next * 2)
    const weights = new Map<number, number>()
    for (const vertex of [i, j]) for (let k = 0; k < 4; k++) weights.set(skinIndex.getComponent(vertex, k), (weights.get(skinIndex.getComponent(vertex, k)) ?? 0) + skinWeight.getComponent(vertex, k))
    const top = [...weights].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 4)
    const total = top.reduce((sum, [, weight]) => sum + weight, 0) || 1
    top.forEach(([bone, weight], k) => {
      out.skinIndex[next * 4 + k] = bone
      out.skinWeight[next * 4 + k] = weight / total
    })
    next++
  }
  for (let i = 0; i < count; i += 3) {
    const [x, y, z] = [i, i + 1, i + 2]
    corner(x), middle(x, y), middle(z, x)
    middle(x, y), corner(y), middle(y, z)
    middle(z, x), middle(y, z), corner(z)
    middle(x, y), middle(y, z), middle(z, x)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(out.position, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(out.normal, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(out.uv, 2))
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(out.skinIndex, 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(out.skinWeight, 4))
  for (const { start, count: size, materialIndex } of source.groups) geometry.addGroup(start * 4, size * 4, materialIndex)
  return geometry
}

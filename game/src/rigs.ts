import * as THREE from 'three'
import type { Prop } from './mounts'

export interface Motion {
  draw: number
  cord: number
  spin: number
  squeeze: number
}

const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)
const PITCH = 0.015
const BEND = 0.8
const POUR = new THREE.Vector3(0.85, -0.35, 0.35).normalize()
const TWINE = new THREE.MeshStandardMaterial({ color: '#6f5f41', roughness: 0.85 })

const line = (radius: number, strands = 0) => {
  const geometry = new THREE.CylinderGeometry(radius, radius, 1, strands ? 9 : 6, strands ? 48 : 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5)
  if (strands) {
    const spots = geometry.getAttribute('position')
    for (let i = 0; i < spots.count; i++) {
      const [x, y, z] = [spots.getX(i), spots.getY(i), spots.getZ(i)]
      const slim = 0.86 + 0.14 * Math.cos(strands * Math.atan2(y, x) - z * 75)
      spots.setXY(i, x * slim, y * slim)
    }
    geometry.computeVertexNormals()
  }
  const mesh = new THREE.Mesh(geometry, TWINE)
  mesh.castShadow = false
  return mesh
}
const lay = (mesh: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) => {
  const gap = to.clone().sub(from)
  mesh.position.copy(from)
  mesh.scale.set(1, 1, Math.max(0.001, gap.length()))
  mesh.quaternion.setFromUnitVectors(Z, gap.normalize())
}

export function flexed(point: THREE.Vector3, axis: 'x' | 'y', long: number, angle: number) {
  const out = Math.sign(long)
  const along = Math.max(0, point[axis] * out)
  const turn = (angle * along) / Math.abs(long)
  const round = Math.abs(long) / angle
  const spare = point[axis] * out - along
  point[axis] = out * (round * Math.sin(turn) + spare + point.z * Math.sin(turn))
  point.z = point.z * Math.cos(turn) - round * (1 - Math.cos(turn))
  return point
}

function supple(limb: THREE.Object3D, tip: THREE.Vector3) {
  const axis = Math.abs(tip.x) > Math.abs(tip.y) ? 'x' : 'y'
  const meshes = limb.children.filter((child): child is THREE.Mesh => child instanceof THREE.Mesh)
  for (const mesh of meshes) {
    const plain = mesh.geometry
    mesh.geometry = plain.clone()
    const spots = plain.getAttribute('position').clone() as THREE.BufferAttribute
    const point = new THREE.Vector3()
    for (let i = 0; i < spots.count; i++) spots.setXYZ(i, ...flexed(point.fromBufferAttribute(spots, i), axis, tip[axis], BEND).toArray())
    const bent = plain.clone().setAttribute('position', spots)
    const faces = plain.getAttribute('normal').clone() as THREE.BufferAttribute
    for (let i = 0; i < faces.count; i++) {
      point.fromBufferAttribute(plain.getAttribute('position') as THREE.BufferAttribute, i)
      const turn = (BEND * Math.max(0, point[axis] * Math.sign(tip[axis]))) / Math.abs(tip[axis])
      point.fromBufferAttribute(faces, i).applyAxisAngle(axis === 'x' ? Y : X, axis === 'x' ? turn * Math.sign(tip.x) : -turn * Math.sign(tip.y))
      faces.setXYZ(i, point.x, point.y, point.z)
    }
    mesh.geometry.morphAttributes = { position: [bent.getAttribute('position') as THREE.BufferAttribute], normal: [faces] }
    mesh.updateMorphTargets()
  }
  const bent = flexed(tip.clone(), axis, tip[axis], BEND)
  return (draw: number) => {
    for (const mesh of meshes) mesh.morphTargetInfluences![0] = draw
    return tip.clone().lerp(bent, draw).add(limb.position)
  }
}

function strung({ body, spot, part }: Prop, carried: boolean) {
  const flexes = (['limbA', 'limbB'] as const).map((name) => supple(part(name)!, part(`${name}Tip`)!.position))
  const strings = flexes.map(() => (carried ? line(0.0017) : line(0.0042, 3)))
  body.add(...strings)
  const [free, drawn] = [spot('nockFree').position, spot('nockDrawn').position]
  const [load, tool, nut, lever] = (['load', 'tool', 'nut', 'lever'] as const).map(part)
  const seat = load!.position.clone()
  tool?.traverse((piece) => (piece.visible = false))
  return ({ draw, squeeze }: Motion) => {
    const nock = free.clone().lerp(drawn, draw)
    flexes.forEach((flex, i) => lay(strings[i], flex(draw), nock))
    if (carried) load!.position.copy(nock)
    else {
      load!.position.copy(seat)
      load!.rotation.set(0, 0, 0)
    }
    tool?.position.copy(nock).add(new THREE.Vector3(0, 0.006, 0))
    tool?.rotation.set(0.45 - 1.05 * draw, 0, 0)
    nut?.rotation.set(1.2 * (1 - Math.max(0, Math.min(1, (draw - 0.92) / 0.08))), 0, 0)
    lever?.rotation.set(0.08 * squeeze, 0, 0)
  }
}

function sawing({ body, spot, part }: Prop) {
  const [top, low, toggle] = [part('chainTop')!, part('chainLow')!, part('cord')!]
  const rope = line(0.0014)
  body.add(rope)
  const [rest, near, far] = [spot('cordRest').position, spot('pull').position, spot('back').position]
  const can = part('round')!
  can.traverse((piece) => (piece.visible = false))
  const mouth = spot('mouth').position
  return ({ spin, cord }: Motion) => {
    can.quaternion.setFromUnitVectors(Y, POUR)
    can.position.copy(mouth).addScaledVector(POUR, -0.088)
    top.position.z = (spin % 1) * PITCH
    low.position.z = -(spin % 1) * PITCH
    toggle.position.copy(rest)
    toggle.quaternion.identity()
    if (cord > 0.001) toggle.position.lerp(near.clone().lerp(far, cord), Math.min(1, cord * 5))
    rope.visible = cord > 0.001
    lay(rope, rest, toggle.position)
  }
}

function fed({ part }: Prop) {
  const load = part('load')!
  const seat = load.position.clone()
  return () => {
    load.position.copy(seat)
    load.rotation.set(0, 0, 0)
  }
}

export function rigged(kind: string, prop: Prop) {
  if (kind === 'bow') return strung(prop, true)
  if (kind === 'crossbow') return strung(prop, false)
  if (kind === 'chainsaw') return sawing(prop)
  if (kind === 'nailgun') return fed(prop)
  return () => undefined
}

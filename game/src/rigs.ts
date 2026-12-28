import * as THREE from 'three'
import { TAN } from './arsenal/smith'
import type { Prop } from './mounts'

export interface Motion {
  draw: number
  cord: number
  spin: number
  loaded: boolean
}

const Z = new THREE.Vector3(0, 0, 1)
const PITCH = 0.015
const line = (radius: number) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), TAN)
  mesh.castShadow = false
  return mesh
}
const lay = (mesh: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) => {
  const gap = to.clone().sub(from)
  mesh.position.copy(from)
  mesh.scale.set(1, 1, Math.max(0.001, gap.length()))
  mesh.quaternion.setFromUnitVectors(Z, gap.normalize())
}

function strung({ body, spot, part }: Prop, carried: boolean) {
  const limbs = (['limbA', 'limbB'] as const).map((name) => part(name)!)
  const strings = limbs.map(() => line(0.0016))
  body.add(...strings)
  const [free, drawn] = [spot('nockFree').position, spot('nockDrawn').position]
  const load = part('load')!
  return ({ draw }: Motion) => {
    const nock = free.clone().lerp(drawn, draw)
    limbs.forEach((limb, i) => {
      const bend = new THREE.Vector3(...(limb.userData.bend as [number, number, number])).multiplyScalar(draw)
      limb.rotation.set(bend.x, bend.y, bend.z)
      limb.updateMatrix()
      const tip = part(i ? 'limbBTip' : 'limbATip')!.position.clone().applyMatrix4(limb.matrix)
      lay(strings[i], tip, nock)
    })
    if (carried) load.position.copy(nock)
  }
}

function sawing({ body, spot, part }: Prop) {
  const [top, low, toggle] = [part('chainTop')!, part('chainLow')!, part('cord')!]
  const rope = line(0.0014)
  body.add(rope)
  const [rest, near, far] = [spot('cordRest').position, spot('pull').position, spot('back').position]
  return ({ spin, cord }: Motion) => {
    top.position.z = (spin % 1) * PITCH
    low.position.z = -(spin % 1) * PITCH
    toggle.position.copy(rest)
    if (cord > 0.001) toggle.position.lerp(near.clone().lerp(far, cord), Math.min(1, cord * 12))
    rope.visible = cord > 0.001
    lay(rope, rest, toggle.position)
  }
}

export function rigged(kind: string, prop: Prop) {
  if (kind === 'bow') return strung(prop, true)
  if (kind === 'crossbow') return strung(prop, false)
  if (kind === 'chainsaw') return sawing(prop)
  return () => undefined
}

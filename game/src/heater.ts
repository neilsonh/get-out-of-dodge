import * as THREE from 'three'
import type { Build } from './arsenal/build'
import type { Effects } from './effects'

const LIT = new Set(['glow', 'rounds'])
const [DULL, BRIGHT] = [new THREE.Color(0.2, 0.03, 0.012), new THREE.Color(3.4, 1.05, 0.2)]
const [IDLE, COOLS] = [0.4, 0.55]

const wire = new THREE.MeshBasicMaterial({ color: BRIGHT, side: THREE.DoubleSide })
const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.1, 1.9) })
const shell = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.7, 0.06), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })

export function kindle(build: Build) {
  for (const part of [...build.parts, ...(build.mag ?? [])]) if (LIT.has(part.name)) Object.assign(part, { material: wire, castShadow: false, receiveShadow: false })
  return build
}

export function stoke(since: number, loaded: boolean) {
  const heat = loaded ? IDLE + (1 - IDLE) * Math.max(0, 1 - since / COOLS) : Math.max(0, 1 - since / COOLS)
  wire.color.lerpColors(DULL, BRIGHT, heat)
}

export function modelBolt() {
  const body = new THREE.Group()
  for (const [wide, long, paint] of [[0.055, 0.5, core], [0.13, 0.85, shell]] as const) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), paint)
    mesh.scale.set(wide, wide, long)
    body.add(mesh)
  }
  return body
}

export function wake(effects: Effects, at: THREE.Vector3) {
  effects.puff(at, { color: '#ff8f2e', from: 0.34, to: 0.06, life: 0.3, strong: 1, wild: 0.2, rise: 0.1, hot: true })
}

export function scald(effects: Effects, at: THREE.Vector3) {
  effects.puff(at, { color: '#fff0d0', from: 2.4, to: 4.6, life: 0.1, strong: 1, wild: 0, rise: 0, hot: true })
  for (let i = 0; i < 7; i++) effects.puff(at, { color: i % 2 ? '#ff5a14' : '#ffa03c', from: 0.7, to: 2.6 + Math.random(), life: 0.24 + Math.random() * 0.2, strong: 0.8, wild: 5, rise: 1.4, hot: true })
  for (let i = 0; i < 12; i++) effects.puff(at, { color: '#ffd08a', from: 0.08, to: 0.02, life: 0.4 + Math.random() * 0.4, strong: 1, wild: 15, rise: 5, weight: 13, hot: true })
  for (let i = 0; i < 4; i++) effects.puff(at, { color: '#8d8378', from: 0.5, to: 2.2, life: 0.8 + Math.random() * 0.5, strong: 0.3, wild: 1.6, rise: 1.6 })
}

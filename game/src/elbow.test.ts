import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { apart, jointed, swivel, type Bend } from './elbow.ts'

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const EYES = { at: at(0, 0, 0), share: 1 }
const [ARM, LOWER] = [0.27, 0.26]
const bend = (from: THREE.Vector3, to: THREE.Vector3): Bend => ({ from, to, upper: ARM, fore: LOWER })
const ways = Array.from({ length: 60 }, (_, i) => at(Math.sin(i * 2.4) * Math.sqrt(1 - ((i / 30) - 1) ** 2), i / 30 - 1, Math.cos(i * 2.4) * Math.sqrt(1 - ((i / 30) - 1) ** 2)))
const near = (line: Bend, out: THREE.Vector3) => {
  const elbow = jointed(line, out)
  return [apart(EYES.at, line.from, elbow), apart(EYES.at, elbow, line.to)]
}

test('no elbow direction can bring an arm into the clear space around the eyes', () => {
  let blocked = 0
  for (const side of [-1, 1]) {
    for (const x of [-0.2, 0, 0.2]) for (const y of [-0.3, -0.15, 0]) for (const z of [-0.22, -0.35, -0.45]) {
      const line = bend(at(side * 0.19, -0.24, 0.06), at(x, y, z))
      if (Math.hypot(x, y, z) < 0.19) continue
      const free = at(side * 0.4, -1, 0.3)
      const best = near(line, swivel(line, free, EYES, null, Infinity))
      if (Math.min(...best) < 0.165) continue
      for (const way of ways) {
        const [upper, fore] = near(line, swivel(line, way, EYES, null, Infinity))
        assert.ok(upper > 0.16 && fore > 0.16, `${[side, x, y, z]} ${way.toArray()} ${upper} ${fore}`)
        blocked += Number(Math.min(...near(line, swivel(line, way, null, null, Infinity))) < 0.1)
      }
    }
  }
  assert.ok(blocked > 20)
})

test('the elbow swings round and never jumps, however suddenly it is asked to', () => {
  const line = bend(at(0.19, -0.24, 0.06), at(-0.05, -0.1, -0.35))
  for (const eye of [EYES, null]) {
    let last = swivel(line, at(1, -1, 0), eye, null, Infinity)
    for (const way of ways) {
      const next = swivel(line, way, eye, last, 0.1)
      assert.ok(jointed(line, next).distanceTo(jointed(line, last)) < 0.03)
      last = next
    }
  }
})

test('an elbow with nothing in its way goes where it is asked', () => {
  const line = bend(at(0.19, -1.24, 0.06), at(-0.05, -1.1, -0.35))
  const out = swivel(line, at(0.3, -1, 0), EYES, null, Infinity)
  const along = line.to.clone().sub(line.from).normalize()
  const wanted = at(0.3, -1, 0)
  assert.ok(out.distanceTo(wanted.addScaledVector(along, -wanted.dot(along)).normalize()) < 1e-6)
})

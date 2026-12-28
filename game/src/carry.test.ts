import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { basis, drawn, facing, HUNG, resting, rounding, sheathed, slung, type Placed } from './carry.ts'
import type { Melee } from './goods.ts'

const [AHEAD, LEFT, UP] = [new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)]
const TIPS: Record<Melee, number> = { knife: 0.28, bat: 0.76, crowbar: 0.6, sword: 0.78, golf: 0.78, guitar: 0.37 }
const HIP = 0.86
const KINDS = Object.keys(TIPS) as Melee[]
const frames = (count: number) => Array.from({ length: count + 1 }, (_, i) => i / count)

test('nothing carried hangs near the ground or crosses the back', () => {
  for (const melee of KINDS) {
    const rest = resting(melee, AHEAD, LEFT)
    const { at } = HUNG[melee]
    const tip = UP.clone().applyQuaternion(rest).multiplyScalar(TIPS[melee]).add(new THREE.Vector3(at[1], HIP + at[2], at[0]))
    assert.ok(tip.y > 0.34, `${melee} ${tip.y}`)
    assert.ok(tip.x > 0.2, `${melee} ${tip.x}`)
  }
})

test('a drawn weapon starts at rest, ends in the hand and never jumps', () => {
  for (const melee of KINDS) {
    const rest = resting(melee, AHEAD, LEFT)
    const held = basis(new THREE.Vector3(-0.3, 0.86, -0.3), new THREE.Vector3(0.4, 0.2, 0.9))
    assert.ok(drawn(held, rest, AHEAD, LEFT, 1).angleTo(rest) < 1e-3)
    assert.ok(drawn(held, rest, AHEAD, LEFT, 0).angleTo(held) < 1e-3)
    const turns = frames(12).map((share) => drawn(held, rest, AHEAD, LEFT, share))
    turns.slice(1).forEach((turn, i) => assert.ok(turn.angleTo(turns[i]) < 0.6, `${melee} ${i}`))
  }
})

test('the draw takes most of the time before a hit lands', () => {
  assert.deepEqual([sheathed(0, 0.55), sheathed(0.18, 0.37), sheathed(0.55, 0)], [1, 0, 1])
  assert.equal(sheathed(0.3, 0.65), 0)
  assert.ok(sheathed(0.18, 0.8) > 0)
  assert.deepEqual([slung(0, 1), slung(0.3, 0.3), slung(1, 0)], [1, 0, 1])
})

test('a long gun goes round the side of the body, not through it', () => {
  const held: Placed = { at: new THREE.Vector3(-0.14, 1.22, 0.34), turn: facing(new THREE.Vector3(0.1, -0.05, 1), UP) }
  const back: Placed = { at: new THREE.Vector3(0.075, 1.28, -0.19), turn: facing(new THREE.Vector3(-0.36, -1, 0), new THREE.Vector3(-1, 0, 0)) }
  const shape = [...frames(22).flatMap((share) => [-0.03, 0.03].flatMap((x) => [-0.05, 0.05].map((y) => new THREE.Vector3(x, y, share * 0.88 - 0.32)))), new THREE.Vector3(0, -0.2, 0.08)]
  const deep = ({ at, turn }: Placed) =>
    Math.max(0, ...shape.map((spot) => spot.clone().applyQuaternion(turn).add(at)).map(({ x, y, z }) => (y > 0.95 && y < 1.45 ? 1 - Math.hypot(x / 0.16, z / 0.1) : 0)))
  const placed = frames(26).map((share) => rounding(held, back, true, share))
  for (const spot of placed) assert.ok(deep(spot) <= deep(held) + 0.01, `${deep(spot)}`)
  placed.slice(1).forEach(({ at }, i) => assert.ok(at.distanceTo(placed[i].at) < 0.07))
  assert.ok(placed[0].at.distanceTo(held.at) < 1e-6 && placed[26].at.distanceTo(back.at) < 1e-6)
})

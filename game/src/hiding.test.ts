import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLOSEST, FARTHEST, nooks } from './hiding.ts'

const wall = (x: number) => x > 100 && x < 110

test('the box sits against a wall, facing away from it, out of sight of the street', () => {
  const found = nooks([0, 0], wall, () => true, ([x]) => x < 105)
  assert.ok(found.length > 3)
  for (const { at: [x, z], turn } of found) {
    assert.ok(x >= 110 && x < 112)
    assert.ok(Math.sin(turn) > 0.7)
    const away = Math.hypot(x, z)
    assert.ok(away >= CLOSEST && away <= FARTHEST)
  }
})

test('a town with nowhere to hide it says so', () => {
  assert.equal(nooks([0, 0], () => false, () => true, () => false).length, 0)
})

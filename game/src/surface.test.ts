import assert from 'node:assert/strict'
import { test } from 'node:test'
import { surfaces } from './surface.ts'

test('feet sound like what is under them', () => {
  const pixels = [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 0, 255, 255, 0, 0, 255]
  const under = surfaces({ size: 20, side: 2, pixels, paved: () => false, lawn: (x) => x > 9, road: (x, z) => x < -9 && z > 9 })
  assert.equal(under(-5, -5), 'grass')
  assert.equal(under(5, -5), 'hard')
  assert.equal(under(-5, 5), 'dirt')
  assert.equal(under(-9.5, 9.5), 'hard')
  assert.equal(under(9.5, 5), 'grass')
  assert.equal(under(500, -500), 'grass')
})

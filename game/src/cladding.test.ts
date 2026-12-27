import assert from 'node:assert/strict'
import { test } from 'node:test'
import { brickOf, brightened, finishOf, wallColor } from './cladding.ts'

const bright = (color: string) => [1, 3, 5].reduce((sum, at) => sum + parseInt(color.slice(at, at + 2), 16), 0) / 3

test('a mapped color wins over one measured from photos', () => {
  assert.equal(wallColor({ wall: '#f0f0f0' }, '#565b5c'), '#f0f0f0')
  assert.equal(wallColor({ wall: '#f0f0f0' }, undefined), '#f0f0f0')
  assert.equal(wallColor({ wall: null }, undefined), undefined)
})

test('a color measured from glimpses loses half of its shade', () => {
  const lifted = wallColor({}, '#4a3a30')!
  assert.ok(bright(lifted) > bright('#4a3a30') * 1.4 && bright(lifted) < 140)
  assert.ok(bright(wallColor({}, '#f4f0e8')!) < bright('#f4f0e8'))
})

test('a shaded gray is never the color of a church or a brick wall', () => {
  assert.equal(wallColor({ use: 'temple' }, '#655256'), undefined)
  assert.equal(wallColor({ material: 'brick' }, '#6a6b70'), undefined)
  assert.ok(wallColor({ use: 'church' }, '#8c5548'))
})

test('lighting a color up keeps its hue and never overflows', () => {
  assert.equal(brightened('#404040', 1), '#404040')
  assert.ok(bright(brightened('#402010', 2)) > bright('#402010') * 1.2)
  assert.equal(brightened('#f0f0f0', 4), '#ffffff')
})

test('mapped materials pick the matching finish', () => {
  assert.deepEqual(['brick', 'stone', 'timber_framing', 'straw', null].map(finishOf), ['brick', 'stone', 'wood', undefined, undefined])
  assert.ok(brickOf({ material: 'brick', seed: 7 }))
  assert.equal(brickOf({ material: 'stone', seed: 7 }), undefined)
})

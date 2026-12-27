import assert from 'node:assert/strict'
import { test } from 'node:test'
import { brickOf, finishOf, wallColor } from './cladding.ts'

const bright = (color: string) => [1, 3, 5].reduce((sum, at) => sum + parseInt(color.slice(at, at + 2), 16), 0) / 3

test('a mapped color wins over one measured from photos', () => {
  assert.equal(wallColor({ wall: '#f0f0f0' }, '#565b5c', false), '#f0f0f0')
  assert.equal(wallColor({ wall: '#f0f0f0' }, undefined, false), '#f0f0f0')
  assert.equal(wallColor({ wall: null }, undefined, false), undefined)
})

test('a color measured from glimpses loses half of its shade', () => {
  const lifted = wallColor({}, '#4a3a30', false)!
  assert.ok(bright(lifted) > bright('#4a3a30') * 1.4 && bright(lifted) < 140)
  assert.ok(bright(wallColor({}, '#f4f0e8', false)!) < bright('#f4f0e8'))
  assert.equal(wallColor({}, '#4a3a30', true), '#4a3a30')
})

test('a shaded gray is never the color of a church or a brick wall', () => {
  assert.equal(wallColor({ use: 'temple' }, '#655256', false), undefined)
  assert.equal(wallColor({ material: 'brick' }, '#6a6b70', false), undefined)
  assert.ok(wallColor({ use: 'church' }, '#8c5548', false))
})

test('mapped materials pick the matching finish', () => {
  assert.deepEqual(['brick', 'stone', 'timber_framing', 'straw', null].map(finishOf), ['brick', 'stone', 'wood', undefined, undefined])
  assert.ok(brickOf({ material: 'brick', seed: 7 }))
  assert.equal(brickOf({ material: 'stone', seed: 7 }), undefined)
})

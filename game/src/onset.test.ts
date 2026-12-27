import assert from 'node:assert/strict'
import { test } from 'node:test'
import { start } from './onset.ts'

test('silence before a sound is skipped so it plays the moment it is asked for', () => {
  const wave = new Float32Array(1000)
  wave[400] = 0.01
  wave[500] = -0.8
  assert.equal(start(wave), 500)
  assert.equal(start(new Float32Array(10)), 0)
})

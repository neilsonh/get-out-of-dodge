import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spare } from './spare.ts'

const quiet = { stopped: false, slow: false, moving: false }

test('photos wait only while a slow computer is driving', () => {
  assert.equal(spare({ ...quiet, slow: true, moving: true }), 0)
  assert.equal(spare({ ...quiet, moving: true }), 1)
  assert.equal(spare({ ...quiet, slow: true }), 1)
  assert.equal(spare(quiet), 2)
  assert.equal(spare({ ...quiet, stopped: true, slow: true }), 3)
})

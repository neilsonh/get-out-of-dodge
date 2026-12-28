import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cover, guarded, noticed, sight } from './spotted.ts'

test('plain clothes shorten how far cops see, standing or crouched', () => {
  assert.deepEqual([sight(false, false), sight(true, false)], [70, 35])
  assert.ok(sight(false, true) < 70 && sight(true, true) < 35)
})

test('guards notice plain clothes from closer and more slowly', () => {
  for (const low of [true, false]) {
    const [usual, plain] = [false, true].map((worn) => guarded(sight(low, worn), low, cover(worn)))
    assert.ok(plain < usual)
    for (const away of [1, plain / 2, plain]) assert.ok(noticed(away, plain, low, cover(true)) < noticed(away, usual, low, 1))
  }
})

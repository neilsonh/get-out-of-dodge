import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mouths } from './mouth.ts'

test('a crowd of cops never shouts all at once, but keeps shouting', () => {
  const mouths = new Mouths()
  let shouts = 0
  for (let i = 0; i < 600; i++) {
    mouths.update(1 / 60)
    for (let cop = 0; cop < 12; cop++) if (mouths.speak('charge')) shouts++
  }
  assert.ok(shouts >= 3 && shouts <= 6)
  assert.ok(mouths.speak('scream'))
})

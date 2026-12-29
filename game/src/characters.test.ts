import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { CHARACTERS, known, untaken } from './characters.ts'
import { SEATS } from './party.ts'

test('there is a character for every seat and a picture of each', () => {
  assert.ok(CHARACTERS.length >= SEATS)
  CHARACTERS.forEach((_, who) => assert.ok(existsSync(new URL(`./faces/${who}.webp`, import.meta.url)), String(who)))
})

test('a free character is kept and a taken one gives the first free one', () => {
  assert.equal(untaken(3, [0, 1]), 3)
  assert.equal(untaken(0, [0, 1, 3]), 2)
})

test('only real characters are known', () => {
  assert.ok(known(0) && known(CHARACTERS.length - 1))
  for (const wrong of [-1, CHARACTERS.length, 1.5, '1', null, undefined]) assert.ok(!known(wrong))
})

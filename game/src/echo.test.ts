import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openness } from './echo.ts'

test('an open field is fully open and an alley is mostly closed', () => {
  assert.equal(openness(() => false, 0, 0), 1)
  const alley = openness((x) => Math.abs(x) > 2, 0, 0)
  assert.ok(alley > 0.1 && alley < 0.5)
})

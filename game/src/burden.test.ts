import assert from 'node:assert/strict'
import { test } from 'node:test'
import { heft, KILOS } from './burden.ts'
import { SHOTS } from './goods.ts'

test('every gun has a weight and machine guns are the heaviest', () => {
  for (const gun of Object.keys(SHOTS)) assert.ok(KILOS[gun as keyof typeof KILOS] > 0, gun)
  assert.ok(heft('p38') < heft('mp5') && heft('mp5') < heft('ak47') && heft('ak47') < heft('m60'))
  assert.deepEqual([heft('glock'), heft('m60')], [0, 1])
})

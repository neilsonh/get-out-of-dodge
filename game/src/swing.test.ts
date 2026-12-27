import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lasting, swinging } from './swing.ts'

const WINDS = [0.28, 0.38, 0.5]

test('the baton is up and behind before the hit and pointing at the player when it lands', () => {
  for (const wind of WINDS) {
    const raised = swinging(wind - 0.11, wind)
    assert.ok(raised.share > 0.95 && raised.upper[2] > 0.6 && raised.fore[0] < -0.3)
    const met = swinging(wind, wind)
    assert.ok(met.share === 1 && met.fore[0] > 0.9 && Math.abs(met.fore[2]) < 0.2)
    assert.ok(swinging(wind + 0.1, wind).upper[2] < -0.6)
  }
})

test('the arm leaves and returns to rest without a jump', () => {
  for (const wind of WINDS) {
    assert.equal(swinging(0, wind).share, 0)
    assert.equal(swinging(lasting(wind), wind).share, 0)
    for (let clock = 0; clock < lasting(wind); clock += 1 / 120) {
      const [now, next] = [swinging(clock, wind), swinging(clock + 1 / 120, wind)]
      for (const part of ['upper', 'fore'] as const) if (now.share > 0.2) assert.ok(Math.hypot(...now[part].map((value, i) => value - next[part][i])) < 0.35)
      assert.ok(Math.abs(now.share - next.share) < 0.09)
    }
  }
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fateOf, Tumble } from './tumble.ts'

const [LONG, ROOF] = [4.7, 1.45]

function hit(fast: number, { alive = true, yaw = 0, stays = false } = {}) {
  const body = new Tumble(fateOf(fast), fast, [0, 1], yaw, 0, 0, () => 0.5)
  let car = -LONG / 2 - 0.3
  let [peak, crossed, behind] = [0, false, false]
  const events: string[] = []
  for (let time = 0; time < 8 && events.at(-1) !== 'risen'; time += 1 / 60) {
    car += stays ? 0 : fast * 0.8 * (1 / 60)
    const over = (z: number) => Math.abs(z - car) < LONG / 2
    const event = body.update(1 / 60, alive, { top: (_, z) => (over(z) ? ROOF : 0), open: () => true, out: () => [1, 0] })
    if (event) events.push(event)
    peak = Math.max(peak, body.high)
    if (over(body.z) && body.high > ROOF) crossed = true
    if (car - LONG / 2 > body.z) behind = true
  }
  return { body, peak, crossed, behind, events }
}

test('the faster the car, the worse it goes', () => {
  assert.deepEqual([4, 10, 20].map(fateOf), ['knock', 'under', 'over'])
})

test('a fast car sends someone over the roof and out the back', () => {
  for (const fast of [14, 17, 20, 23]) {
    const { body, crossed, behind, peak } = hit(fast, { alive: false })
    assert.ok(crossed && behind && peak > 1.7 && peak < 5, `${fast} ${crossed} ${behind} ${peak}`)
    assert.ok(body.landed && Math.abs(body.high - 0.27) < 0.05 && Math.abs(Math.cos(body.pitch)) < 0.05)
  }
})

test('a medium car goes over someone who stays on the ground', () => {
  const { body, behind, peak } = hit(10, { alive: false })
  assert.ok(behind && peak <= 0.95)
  assert.ok(Math.abs(body.high - 0.27) < 0.05)
})

test('someone alive gets back on their feet, facing either way', () => {
  for (const fast of [4, 10, 20]) {
    for (const yaw of [0, Math.PI]) {
      const { body, events } = hit(fast, { yaw })
      assert.equal(events.at(-1), 'risen')
      assert.ok(Math.cos(body.pitch) > 0.97 && body.high > 0.8, `${fast} ${yaw} ${body.pitch} ${body.high}`)
    }
  }
})

test('the dead stay down and someone under a parked car crawls out before standing', () => {
  assert.equal(hit(10, { alive: false }).body.up, 0)
  const under = new Tumble('knock', 4, [0, 1], 0, 0, 0)
  let risen = 0
  for (let i = 0; i < 600 && !risen; i++) if (under.update(1 / 60, true, { top: (x) => (x < 1 ? ROOF : 0), open: () => true, out: () => [1, 0] }) === 'risen') risen = under.x
  assert.ok(risen >= 1)
})

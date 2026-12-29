import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FITTINGS } from './fittings.ts'
import { flipping } from './flip.ts'
import { SHOTS, type Gun } from './goods.ts'
import { Reload, type Beat } from './reload.ts'

const TAPED = (Object.keys(FITTINGS) as Gun[]).filter((gun) => FITTINGS[gun]!.taped)
const job = (gun: Gun, flip: boolean, empty = false) => ({ feed: SHOTS[gun].feed, time: SHOTS[gun].reload, racks: SHOTS[gun].racks, count: 30, empty, flip })

function run(gun: Gun, flip: boolean, empty = false) {
  const reload = new Reload(job(gun, flip, empty))
  const beats: Beat[] = []
  while (!reload.done) beats.push(...reload.update(1 / 120))
  return { beats, long: reload.plan.long }
}

test('flipping a taped pair is clearly quicker and drops nothing', () => {
  for (const gun of TAPED) for (const empty of [false, true]) {
    const [flip, fresh] = [run(gun, true, empty), run(gun, false, empty)]
    assert.ok(flip.long < fresh.long * 0.82, `${gun} ${flip.long} ${fresh.long}`)
    assert.ok(!flip.beats.includes('drop') && !flip.beats.includes('fresh'))
    assert.equal(flip.beats.filter((beat) => beat === 'in').length, 1)
  }
})

test('the pair turns right over while it is out of the gun', () => {
  const reload = new Reload(job('ak47', true))
  let last = 0
  let most = 0
  while (!reload.done) {
    reload.update(1 / 240)
    const { spin, roll } = flipping(reload.job, reload.clock, reload.carrying !== 'mag')
    if (reload.carrying !== 'mag') assert.deepEqual([spin, roll], [0, 0])
    else {
      assert.ok(spin <= last + 1e-9)
      last = spin
      most = Math.max(most, -roll)
    }
  }
  assert.ok(Math.abs(last + Math.PI) < 1e-6)
  assert.ok(most > 1.5 && most < 1.9)
  assert.deepEqual(flipping({ time: 2 }, 0.8, false), { spin: 0, roll: 0, ahead: 0, above: 0 })
})

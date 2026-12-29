import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GAITS } from './feeding.ts'
import { SHOTS, type Gun } from './goods.ts'
import { planned } from './reload.ts'

const ways = Object.keys(GAITS) as (keyof typeof GAITS)[]

test('the gun moves through every loose-round reload and comes back to rest, without changing its time', () => {
  for (const way of ways) for (const count of [1, 5, 10]) for (const empty of [true, false]) {
    const { feed, reload, strip, racks } = SHOTS[way as Gun]
    const job = { feed: strip && count % 5 === 0 ? 'strip' as const : feed, time: reload, count, empty, racks }
    const [bare, moved] = [planned(job), planned({ ...job, way })]
    const { moves, kicks } = moved.handled!
    assert.equal(moved.long, bare.long)
    assert.ok(moves.every(([at], i) => at >= 0 && at <= 1 && (i === 0 || at > moves[i - 1][0])), way)
    assert.ok(moves[moves.length - 1].slice(1).every((lean) => lean === 0))
    assert.ok(kicks.length && kicks.every(([at]) => at > 0 && at < 1))
  }
})

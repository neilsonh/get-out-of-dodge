import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SHOTS, type Gun } from './goods.ts'
import { Handling, MANNERS, swayed } from './handling.ts'
import { level, planned, Reload, type Beat } from './reload.ts'

const job = (gun: Gun, empty: boolean, way: string | undefined = gun) => ({ feed: SHOTS[gun].feed, time: SHOTS[gun].reload, racks: SHOTS[gun].racks, count: 7, empty, way })
const each = (check: (gun: Gun, empty: boolean) => void) => {
  for (const gun of Object.keys(MANNERS) as Gun[]) for (const empty of [false, true]) check(gun, empty)
}

test('a gun with its own manner takes exactly as long to reload as before', () => {
  each((gun, empty) => assert.ok(Math.abs(planned(job(gun, empty)).long - planned({ ...job(gun, empty), way: undefined }).long) < 1e-9, gun))
})

test('every track runs forward, ends before the reload does and leaves both hands on the gun', () => {
  each((gun, empty) => {
    const { long, left, right, travel, beats, slide, lean, handled } = planned(job(gun, empty))
    for (const track of [left, right, travel, beats, slide!, lean!, handled!.moves, handled!.kicks]) for (let i = 1; i < track.length; i++) assert.ok(track[i][0] >= track[i - 1][0], JSON.stringify([gun, empty, track]))
    assert.deepEqual([left.at(-1)![1], right.at(-1)![1]], ['home', 'home'])
    assert.deepEqual([level(travel, long), level(lean!, long)], [0, 0])
    assert.ok(beats.at(-1)![0] < long)
    assert.ok(swayed(handled!.moves, 1).every((value) => value === 0))
  })
})

test('a taped first swap keeps its turn, is quicker, and ends with the same release as any other swap', () => {
  each((gun, empty) => {
    const [flip, usual] = [planned({ ...job(gun, empty), flip: true }), planned(job(gun, empty))]
    assert.ok(flip.long < usual.long * 0.89, gun)
    assert.deepEqual(flip.beats.slice(0, 3).map(([, beat]) => beat), ['out', 'turn', 'in'])
    assert.ok(Math.abs(flip.beats[2][0] - SHOTS[gun].reload * 0.505) < 1e-9)
    assert.deepEqual(flip.beats.slice(3).map(([, beat]) => beat), usual.beats.slice(4).map(([, beat]) => beat))
    for (const track of [flip.left, flip.right, flip.travel, flip.handled!.moves, flip.handled!.kicks]) for (let i = 1; i < track.length; i++) assert.ok(track[i][0] >= track[i - 1][0], gun)
    assert.deepEqual([flip.left.at(-1)![1], flip.right.at(-1)![1], level(flip.travel, flip.long)], ['home', 'home', 0])
  })
})

test('only an empty gun is closed by hand, and the hand is there when it closes', () => {
  each((gun, empty) => {
    const { beats, left, right, long } = planned(job(gun, empty))
    const close = beats.find(([, beat]) => beat === 'close')
    assert.equal(Boolean(close), empty)
    if (!close) return
    const near = [...left, ...right].filter(([at, spot]) => ['slap', 'back', 'pull'].includes(spot) && Math.abs(at - close[0]) < long * 0.05)
    assert.ok(near.length, gun)
  })
})

test('the old magazine goes, the fresh one comes and it is seated once', () => {
  each((gun, empty) => {
    const reload = new Reload(job(gun, empty))
    const heard: Beat[] = []
    while (!reload.done) heard.push(...reload.update(1 / 60))
    assert.deepEqual(heard.slice(0, 4), ['out', 'drop', 'fresh', 'in'])
    assert.equal(reload.carrying, null)
  })
})

test('the gun is still again soon after, at any frame rate', () => {
  for (const rate of [30, 60, 120]) each((gun, empty) => {
    const { long, handled } = planned(job(gun, empty))
    const handling = new Handling()
    let most = 0
    for (let clock = 0; clock < long; clock += 1 / rate) most = Math.max(most, Math.abs(handling.step(1 / rate, handled!, clock, long).roll))
    for (let i = 0; i < rate * 0.5; i++) handling.step(1 / rate, null, 0, 1)
    const after = Object.values(handling.step(1 / rate, null, 0, 1))
    assert.ok(most > 0.1 && most < 1.5, `${gun} ${most}`)
    assert.ok(after.every((value) => Math.abs(value) < 0.004), `${gun} ${after}`)
  })
})

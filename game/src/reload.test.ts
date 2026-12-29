import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SHOTS, GUNS, Pockets } from './goods.ts'
import { kneed } from './toggle.ts'
import { level, planned, raised, Reload, type Beat, type Job } from './reload.ts'

const job = (over: Partial<Job> = {}): Job => ({ feed: 'mag', time: 2, count: 30, empty: false, racks: 'R', ...over })
const run = (reload: Reload, until = Infinity) => {
  const heard: Beat[] = []
  while (!reload.done && reload.clock < until) heard.push(...reload.update(1 / 60))
  return heard
}
const every = (check: (over: Partial<Job>) => void) => {
  for (const feed of ['mag', 'belt', 'shell', 'top', 'strip', 'break', 'cylinder', 'gate', 'clip', 'front', 'rear'] as const) for (const empty of [true, false]) for (const racks of ['L', 'R'] as const) check({ feed, empty, racks, count: feed === 'break' ? 1 : 4 })
}

test('every track runs forward in time and both hands end back on the gun', () => {
  every((over) => {
    const { long, left, right, travel, lid, beats } = planned(job(over))
    for (const track of [left, right, travel, lid, beats]) for (let i = 1; i < track.length; i++) assert.ok(track[i][0] >= track[i - 1][0], JSON.stringify([over, track]))
    assert.equal(left[left.length - 1][1], 'home')
    assert.equal(right[right.length - 1][1], 'home')
    assert.equal(level(travel, long), 0)
    assert.equal(level(lid, long), 0)
    assert.ok(beats[beats.length - 1][0] < long)
  })
})

test('an old magazine leaves before a fresh one goes in', () => {
  assert.deepEqual(run(new Reload(job())), ['out', 'drop', 'fresh', 'in'])
})

test('an empty gun takes longer because it has to be racked', () => {
  const [full, dry] = [new Reload(job()), new Reload(job({ empty: true }))]
  assert.ok(dry.plan.long > full.plan.long + 0.3)
  assert.deepEqual(run(dry).slice(-2), ['open', 'close'])
})

test('a shotgun loads one shell at a time', () => {
  assert.equal(run(new Reload(job({ feed: 'shell', time: 0.5, count: 4 }))).filter((beat) => beat === 'load').length, 4)
})

test('stopping a shell reload keeps the shells already in and finishes the one in hand', () => {
  const reload = new Reload(job({ feed: 'shell', time: 0.5, count: 6 }))
  const before = run(reload, 0.12 + 0.5 * 2 + 0.3)
  reload.finish()
  const after = run(reload)
  assert.equal([...before, ...after].filter((beat) => beat === 'load').length, 3)
})

test('stopping before a shell is picked up loads no more', () => {
  const reload = new Reload(job({ feed: 'shell', time: 0.5, count: 6 }))
  const before = run(reload, 0.12 + 0.5 + 0.05)
  reload.finish()
  assert.equal([...before, ...run(reload)].filter((beat) => beat === 'load').length, 1)
})

test('two shells a trip load the same count in fewer trips, and stopping keeps the pair in hand', () => {
  for (const feed of ['shell', 'top'] as const) for (const [count, trips] of [[6, 3], [5, 3], [1, 1]]) assert.equal(run(new Reload(job({ feed, time: 0.5, count, each: 2 }))).filter((beat) => beat === 'load').length, trips)
  const reload = new Reload(job({ feed: 'shell', time: 0.5, count: 6, each: 2 }))
  const before = run(reload, 0.12 + 0.5 + 0.3)
  reload.finish()
  assert.equal(reload.job.count, 4)
  assert.equal([...before, ...run(reload)].filter((beat) => beat === 'load').length, 2)
})

test('a stripper clip keeps its usual time, goes faster with a faster reload, and repeats with the bolt open', () => {
  const [one, quick, two] = [{}, { time: 0.45 }, { count: 10 }].map((over) => planned(job({ feed: 'strip', time: 0.6, count: 5, ...over })))
  assert.ok(Math.abs(one.long - 2.28) < 1e-9 && Math.abs(quick.long - 2.28 * 0.75) < 1e-9)
  assert.equal(two.beats.map(([, beat]) => beat).join(), 'open,round,in,round,in,close')
  for (let at = 0.4; at < two.long - 0.45; at += 0.05) assert.equal(level(two.travel, at), 1)
  assert.ok(two.long < one.long * 2)
})

test('a gate gun pushes out only its spent cases and then loads that many rounds', () => {
  const heard = run(new Reload(job({ feed: 'gate', time: 0.42, count: 4, spent: 4, live: 2 })))
  assert.equal(heard.filter((beat) => beat === 'eject').length, 4)
  assert.equal(heard.filter((beat) => beat === 'load').length, 4)
  assert.ok(heard.lastIndexOf('eject') < heard.indexOf('load'))
})

test('the cylinder goes round once, a chamber at a time, and stops lined up with the barrel', () => {
  for (let spent = 1; spent <= 6; spent++) {
    const { turn, long } = planned(job({ feed: 'gate', time: 0.42, count: spent, spent, live: 6 - spent }))
    for (let i = 1; i < turn!.length; i++) assert.ok(turn![i][0] >= turn![i - 1][0] && turn![i][1] >= turn![i - 1][1], `${spent} ${i}`)
    assert.equal(level(turn!, long), spent + 6 + 0.5)
  }
})

test('stopping a gate reload at any moment shuts the gate and keeps the rounds already in', () => {
  for (let at = 0.05; at < 5; at += 0.1) {
    const reload = new Reload(job({ feed: 'gate', time: 0.42, count: 6 }))
    const before = run(reload, at).filter((beat) => beat === 'load').length
    reload.finish()
    const after = run(reload)
    assert.ok(before + after.filter((beat) => beat === 'load').length <= 6)
    assert.equal(level(reload.plan.lid, reload.plan.long), 0, `${at}`)
    assert.equal(reload.plan.left[reload.plan.left.length - 1][1], 'home')
    assert.equal((level(reload.plan.turn!, reload.plan.long) + 0.5) % 1, 0, `${at}`)
  }
})

test('a toggle lies flat when shut and folds as far as the bolt travels', () => {
  assert.equal(kneed(39, 40, 0), 0)
  const bend = kneed(39, 40, 1)
  assert.ok(Math.abs(2 * 39 * (1 - Math.cos(bend)) - 40) < 1e-9)
})

test('single rounds move from the pocket to the gun one by one', () => {
  const pockets = new Pockets()
  pockets.loaded.trench = 4
  pockets.spare.trench = 1
  assert.equal(pockets.reload('trench', 1), 1)
  assert.equal(pockets.reload('trench', 1), 0)
  assert.deepEqual([pockets.loaded.trench, pockets.spare.trench], [5, 0])
})

test('spare ammo is always whole magazines', () => {
  for (const gun of GUNS) assert.equal(SHOTS[gun].spare % SHOTS[gun].clip, 0, gun)
})

test('every gun puts its whole load in exactly once', () => {
  for (const gun of GUNS) {
    const { feed, clip, reload, racks, strip } = SHOTS[gun]
    const heard = run(new Reload({ feed: strip ? 'strip' : feed, time: reload, count: clip, empty: true, racks }))
    const single = feed === 'shell' || feed === 'gate' || (feed === 'top' && !strip)
    assert.equal(heard.filter((beat) => beat === (single ? 'load' : 'in')).length, single ? clip : 1, gun)
  }
})

test('a gun is held further out when its magazine sits low or behind the hand, or the hand sits far back', () => {
  const grip = { y: 0, z: -0.02 }
  assert.deepEqual(raised(grip, { y: -0.09, z: 0.1 }), { out: 0, up: 0 })
  assert.deepEqual(raised(grip), { out: 0, up: 0 })
  for (const { out, up } of [raised(grip, { y: -0.09, z: -0.12 }), raised(grip, { y: -0.22, z: 0 }), raised({ y: 0, z: -0.06 })]) assert.ok(out > 0 && up > 0 && out < 0.2 && up < 0.1)
})

test('a gun whose bolt slides back toward the face is held further out and lower', () => {
  const grip = { y: 0, z: -0.074 }
  const [plain, open] = [raised(grip), raised(grip, null, 0.092)]
  assert.ok(open.out > plain.out + 0.09 && open.up < plain.up)
})

test('a rocket is held up beside the tube well before it goes in, and the left hand stays on the gun until the tube is down', () => {
  for (const feed of ['front', 'rear'] as const) {
    const { left, long, beats } = planned({ feed, time: 3, count: 1, empty: true, racks: null })
    assert.equal(long, 3)
    assert.deepEqual(beats.map(([time, beat]) => [Number(time.toFixed(2)), beat]), [[0.84, 'fresh'], [2.25, 'in'], [2.46, 'close']])
    const at = (spot: string) => left.filter(([, name]) => name === spot).map(([time]) => time)
    assert.ok(at('home').some((time) => time > 0.25 && time < 0.4))
    assert.ok(at('mag')[0] - at('pulled')[0] > 0.6)
  }
})

test('the hand is out of sight at the moment a rocket or belt box appears in it, and only then', () => {
  for (const feed of ['front', 'rear', 'belt'] as const) {
    const reload = new Reload(job({ feed, count: 1, empty: true }))
    const { time } = reload.job
    const fresh = reload.plan.beats.find(([, beat]) => beat === 'fresh')![0]
    const dive = (clock: number) => Object.assign(reload, { clock }).dive
    assert.equal(dive(fresh), 1)
    assert.equal(dive(fresh - time * 0.1), 0)
    assert.equal(dive(fresh + time * 0.1), 0)
  }
  assert.equal(new Reload(job()).dive, null)
})

test('each trip to the pouch loads only the shells in his hand', () => {
  for (const each of [undefined, 1, 2]) {
    const pockets = new Pockets()
    pockets.take('spas12')
    pockets.loaded.spas12 = 0
    pockets.spare.spas12 = 40
    const reload = new Reload(job({ feed: 'shell', count: 8, each }))
    const seen = []
    while (!reload.done) for (const beat of reload.update(1 / 60)) if (beat === 'load') {
      pockets.reload('spas12', reload.handful)
      seen.push(pockets.loaded.spas12)
    }
    assert.deepEqual(seen, each === 2 ? [2, 4, 6, 8] : [1, 2, 3, 4, 5, 6, 7, 8])
  }
})

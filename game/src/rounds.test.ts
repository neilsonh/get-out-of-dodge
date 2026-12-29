import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Rounds, wave } from './rounds.ts'
import { baton, breakFor, CALLED, CALLS, gasFor, payFor, pressure, STAGES, toughness } from './run.ts'

test('prep runs out, the whole wave is sent, and clearing it wins the round', () => {
  const rounds = new Rounds()
  assert.equal(rounds.update(500, 0), 'began')
  let standing = 0
  while (rounds.waiting) if (rounds.update(0.5, 0) === 'send') standing++
  assert.equal(standing, wave(1).count)
  assert.equal(rounds.update(0.1, standing), null)
  assert.equal(rounds.update(0.1, 0), 'survived')
  assert.equal(rounds.phase, 'prep')
})

test('a round lasts until the last officer is down', () => {
  const rounds = new Rounds()
  rounds.begin()
  rounds.waiting = 0
  assert.equal(rounds.update(1000, 1), null)
  assert.equal(rounds.update(0.1, 0), 'survived')
})

test('later rounds are never easier', () => {
  for (let round = 1; round < 30; round++) {
    const [now, next] = [wave(round), wave(round + 1)]
    assert.ok(next.count > now.count && next.health >= now.health && next.runners >= now.runners && next.walk >= now.walk && next.run >= now.run)
  }
})

test('early cops hit softer, slower and less often, and it tightens every round', () => {
  assert.ok(wave(1).strike.share <= 0.5 && wave(1).strike.wind >= 0.45)
  for (let round = 1; round < 30; round++) {
    const [now, next] = [wave(round).strike, wave(round + 1).strike]
    assert.ok(next.share >= now.share && next.wind <= now.wind && next.rest <= now.rest && next.grace <= now.grace)
  }
})

test('new kinds of cops arrive one at a time and stay a minority', () => {
  assert.equal(wave(4).shield + wave(4).swat, 0)
  assert.ok(wave(5).shield > 0 && wave(5).swat === 0 && wave(7).swat > 0)
  for (let round = 1; round < 40; round++) assert.ok(wave(round).shield + wave(round).swat < 0.5)
})

const survive = (rounds: Rounds) => {
  rounds.begin()
  rounds.waiting = 0
  rounds.update(0.1, 0)
}

test('the first town starts gently, turns at round five and hits a wall by round eight', () => {
  const rounds = new Rounds()
  const seen: number[][] = []
  for (let i = 0; i < 8; i++) {
    seen.push([rounds.wave.count, rounds.wave.health, rounds.left])
    survive(rounds)
  }
  assert.deepEqual(seen, [[6, 150, 120], [6, 150, 96], [8, 250, 77], [13, 250, 61], [24, 350, 49], [30, 350, 39], [56, 450, 31], [86, 450, 25]])
})

test('a new town is easier than the one left behind and harder than that one was on arrival', () => {
  for (let stage = 1; stage < STAGES; stage++) {
    const [before, now] = [new Rounds(), new Rounds()]
    before.stage = stage
    const opening = before.level
    for (let i = 0; i < 6; i++) survive(before)
    now.stage = stage + 1
    now.arrive(before.round, 0)
    assert.ok(now.level > opening && now.level < before.level, String(stage))
    assert.equal(now.round, 6)
    assert.equal(now.left, 90)
  }
})

test('the same round is the same while it is prepared and while it is fought', () => {
  const rounds = new Rounds()
  for (let i = 0; i < 6; i++) survive(rounds)
  const { level, wave: { health } } = rounds
  rounds.begin()
  assert.deepEqual([rounds.level, rounds.wave.health], [level, health])
})

test('levels stay whole numbers between stages, and batons and breaks stop at their limits', () => {
  for (let stage = 1; stage <= STAGES; stage += 0.13) for (let round = 1; round < 30; round++) {
    assert.ok(Number.isInteger(pressure(stage, round)) && Number.isInteger(toughness(stage, round)))
    assert.ok(pressure(stage, round + 1) >= pressure(stage, round) && pressure(stage, round) <= 30)
  }
  assert.deepEqual([baton(1), baton(5), baton(30)], [1, 1, 2.5])
  assert.equal(breakFor(false, 40), 15)
})

test('gas and pay rise together toward the border', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(gasFor), [10, 20, 30, 40, 50])
  assert.deepEqual([1, 2, 3, 4, 5].map(payFor), [1, 1.3, 1.5, 1.8, 2])
  const rounds = new Rounds()
  for (let i = 0; i < 6; i++) survive(rounds)
  assert.equal(rounds.bonus, 1)
  rounds.stage = 5
  assert.equal(rounds.bonus, 2)
})

test('clothes in a break buy time and one easier round for as long as you stay', () => {
  const [plain, dressed] = [new Rounds(), new Rounds()]
  for (const rounds of [plain, dressed]) for (let i = 0; i < 5; i++) survive(rounds)
  dressed.rest()
  assert.equal(dressed.left, plain.left + 45)
  assert.equal(dressed.round, plain.round)
  const before = new Rounds()
  for (let i = 0; i < 4; i++) survive(before)
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(dressed.wave, before.wave)
    assert.ok(dressed.wave.count < plain.wave.count)
    for (const rounds of [plain, dressed, before]) survive(rounds)
  }
  const back = new Rounds()
  back.arrive(dressed.round, dressed.stayed, dressed.eased)
  assert.equal(back.level, dressed.level)
  back.arrive(dressed.round, 0, dressed.eased)
  assert.equal(back.eased, 0)
  dressed.begin()
  const { left } = dressed
  dressed.eased = 0
  dressed.rest()
  assert.deepEqual([dressed.left, dressed.eased], [left, 0])
})

test('alarms bring only so many extra cops a round', () => {
  const rounds = new Rounds()
  assert.equal(rounds.call(), false)
  for (let round = 0; round < 2; round++) {
    rounds.begin()
    const { waiting } = rounds
    assert.deepEqual(Array.from({ length: CALLS + 2 }, () => rounds.call()), [...Array(CALLS).fill(true), false, false])
    assert.equal(rounds.waiting, waiting + CALLS * CALLED)
    rounds.waiting = 0
    rounds.update(0.1, 0)
  }
})

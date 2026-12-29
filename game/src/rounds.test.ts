import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Rounds, wave } from './rounds.ts'
import { CALLED, CALLS } from './run.ts'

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

test('staying in one town pays more and gets harder, and moving on starts over', () => {
  const rounds = new Rounds()
  const seen: number[][] = []
  for (let i = 0; i < 12; i++) {
    seen.push([rounds.bonus, rounds.level - rounds.round])
    rounds.begin()
    rounds.waiting = 0
    rounds.update(0.1, 0)
  }
  assert.deepEqual([seen[0], seen[4], seen[11]], [[1, 0], [2, 2], [3, 5]])
  rounds.arrived = rounds.round
  assert.deepEqual([rounds.bonus, rounds.level], [1, rounds.round])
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

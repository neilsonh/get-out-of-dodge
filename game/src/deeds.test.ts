import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readDeed } from './deeds.ts'
import { quarry, readSelf } from './hunt.ts'
import { Rounds } from './rounds.ts'
import type { Point } from './town.ts'

test('only well formed requests from friends are listened to', () => {
  const good = { do: 'hit', cop: 3, life: 2, damage: 40, reward: 60, push: [0, 1, 0], spot: [1, 2, 3] }
  assert.deepEqual(readDeed(good), good)
  assert.ok(readDeed({ do: 'begin' }))
  assert.ok(readDeed({ do: 'cop', cop: 1, life: 1, act: { act: 'daze', time: 6 } }))
  for (const bad of [null, 4, {}, { do: 'earn', much: 5000 }, { do: 'got', loot: 'cash' }, { ...good, damage: NaN }, { ...good, damage: -50 }, { ...good, push: [1] }, { do: 'cop', cop: 1, life: 1, act: { act: 'constructor' } }, { do: 'cop', cop: 1, life: 1 }, { do: 'cop', cop: 1, life: 1, act: { act: 'daze', time: 900 } }, { do: 'toString' }]) assert.equal(readDeed(bad), null, JSON.stringify(bad))
})

test('a broken player description becomes a plain one', () => {
  const self = readSelf({ yaw: 'x', noise: 1e9, low: 1, alive: false })
  assert.deepEqual([self.yaw, self.noise, self.low, self.alive], [0, 0, false, false])
  assert.equal(readSelf(null).alive, true)
})

test('a cop goes for the closest player and does not dither between two', () => {
  const hunts = [{ seat: 0, at: [0, 0] as Point }, { seat: 1, at: [20, 0] as Point }]
  assert.equal(quarry(hunts, 9, 15, 0).seat, 1)
  assert.equal(quarry(hunts, 0, 10.5, 0).seat, 0)
  assert.equal(quarry(hunts, 0, 14, 0).seat, 1)
  assert.equal(quarry([hunts[0]], 1, 19, 0).seat, 0)
})

test('more players bring more cops, and one player gets the same as always', () => {
  const count = (players: number) => {
    const rounds = new Rounds()
    rounds.players = players
    rounds.begin()
    return rounds.waiting
  }
  assert.deepEqual([1, 2, 4].map(count), [6, 9, 15])
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { breathe, leave, pause } from './breath.ts'

const settles = (work: Promise<void>) => Promise.race([work.then(() => true), new Promise((done) => setTimeout(() => done(false), 80))])

test('loading goes on until the player leaves, then never again', async () => {
  assert.equal(await settles(pause()), true)
  assert.equal(await settles(breathe()), true)
  const caught = pause()
  leave()
  assert.equal(await settles(caught), false)
  assert.equal(await settles(pause()), false)
})

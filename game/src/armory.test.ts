import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Armory } from './armory.ts'
import type { Gun } from './goods.ts'

const stocked = (broken: Gun[] = []) => {
  const log: string[] = []
  const armory = new Armory({
    has: (gun) => gun !== 'uzi',
    bring: async (gun) => (log.push(`bring ${gun}`), !broken.includes(gun)),
    fit: (gun) => log.push(`fit ${gun}`),
    shed: (gun) => log.push(`shed ${gun}`),
  })
  return { armory, log }
}

test('a gun is fetched once, fitted when ready and dropped long after it is gone', async () => {
  const { armory, log } = stocked()
  const carried = new Set<Gun>(['ak47', 'uzi'])
  armory.update(carried, null, 1)
  armory.update(carried, null, 1)
  assert.deepEqual(log, ['bring ak47'])
  await armory.settled()
  armory.update(carried, null, 1)
  assert.deepEqual(armory.fitted, ['ak47'])
  armory.update(new Set(), null, 15)
  assert.deepEqual(armory.fitted, ['ak47'])
  armory.update(new Set(), null, 15)
  assert.deepEqual(log, ['bring ak47', 'fit ak47', 'shed ak47'])
})

test('a gun in the middle of a reload is not swapped', async () => {
  const { armory, log } = stocked()
  armory.update(new Set(['ak47']), 'ak47', 1)
  await armory.settled()
  armory.update(new Set(['ak47']), 'ak47', 1)
  assert.deepEqual(log, ['bring ak47'])
  armory.update(new Set(['ak47']), null, 1)
  assert.deepEqual(log, ['bring ak47', 'fit ak47'])
})

test('a gun that fails to load is left as it is', async () => {
  const { armory, log } = stocked(['ak47'])
  for (let i = 0; i < 3; i++) {
    armory.update(new Set(['ak47']), null, 1)
    await armory.settled()
  }
  assert.deepEqual(log, ['bring ak47'])
})

test('a heavy melee weapon is fetched and dropped like a gun', async () => {
  const { armory, log } = stocked()
  armory.update(new Set(['sword']), null, 1)
  await armory.settled()
  armory.update(new Set(['sword']), 'sword', 1)
  assert.deepEqual(armory.fitted, [])
  armory.update(new Set(['sword']), null, 1)
  armory.update(new Set(), null, 30)
  assert.deepEqual(log, ['bring sword', 'fit sword', 'shed sword'])
})

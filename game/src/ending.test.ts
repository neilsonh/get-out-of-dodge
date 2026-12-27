import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mock, test } from 'node:test'
import { endGroup } from '../ending.ts'

async function start(script: string) {
  const child = spawn('/bin/sh', ['-c', `${script}\necho up\nwait`], { detached: true, stdio: ['ignore', 'pipe', 'ignore'] })
  await once(child.stdout, 'data')
  return child.pid!
}

const gone = (leader: number) => assert.throws(() => process.kill(-leader, 0))

async function endsSoon(leader: number) {
  const began = Date.now()
  await endGroup(leader)
  assert.ok(Date.now() - began < 2000)
  gone(leader)
}

test('every process of a build ends', { timeout: 5000 }, async () => {
  await endsSoon(await start('sleep 60 & sleep 60 &'))
})

test('a step that ignores the polite signal still ends', { timeout: 5000 }, async () => {
  await endsSoon(await start("trap '' TERM; sleep 60 & sleep 60 &"))
})

test('a paused build still ends', { timeout: 5000 }, async () => {
  const leader = await start('sleep 60 & sleep 60 &')
  process.kill(-leader, 'SIGSTOP')
  await endsSoon(leader)
})

test('a build that already ended is left alone', { timeout: 5000 }, async () => {
  const leader = await start('sleep 60 &')
  await endGroup(leader)
  await endGroup(leader)
  gone(leader)
})

test('only a real process group is ever signalled', async () => {
  const kill = mock.method(process, 'kill', () => true)
  try {
    for (const leader of [1, 0, -1, -500, 2.5, NaN, Infinity, undefined, null, '500']) await assert.rejects(endGroup(leader as number), RangeError)
    assert.equal(kill.mock.callCount(), 0)
  } finally {
    kill.mock.restore()
  }
})

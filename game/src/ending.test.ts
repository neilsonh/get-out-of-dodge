import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mock, test } from 'node:test'
import { endAll, endGroup, endTree } from '../ending.ts'

const posix = { timeout: 5000, skip: process.platform === 'win32' }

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

test('every process of a build ends', posix, async () => {
  await endsSoon(await start('sleep 60 & sleep 60 &'))
})

test('a step that ignores the polite signal still ends', posix, async () => {
  await endsSoon(await start("trap '' TERM; sleep 60 & sleep 60 &"))
})

test('a paused build still ends', posix, async () => {
  const leader = await start('sleep 60 & sleep 60 &')
  process.kill(-leader, 'SIGSTOP')
  await endsSoon(leader)
})

test('a build that already ended is left alone', posix, async () => {
  const leader = await start('sleep 60 &')
  await endGroup(leader)
  await endGroup(leader)
  gone(leader)
})

test('only a real process group is ever signalled', { skip: posix.skip }, async () => {
  const kill = mock.method(process, 'kill', () => true)
  try {
    for (const leader of [1, 0, -1, -500, 2.5, NaN, Infinity, undefined, null, '500']) await assert.rejects(endGroup(leader as number), RangeError)
    assert.equal(kill.mock.callCount(), 0)
  } finally {
    kill.mock.restore()
  }
})

test('on Windows the whole tree is ended, and only while its leader still runs', async () => {
  const asked: unknown[] = []
  await endTree(1234, ((file: string, given: string[], _: object, done: () => void) => {
    asked.push([file, ...given])
    done()
  }) as never)
  assert.deepEqual(asked, [['taskkill', '/pid', '1234', '/t', '/f']])
  await assert.rejects(endTree(1), RangeError)
  const ended: string[] = []
  const ways = [async () => void ended.push('group'), async () => void ended.push('tree')] as [typeof endGroup, typeof endTree]
  await endAll({ pid: 5, exitCode: null, signalCode: null }, true, ways)
  await endAll({ pid: 5, exitCode: 0, signalCode: null }, true, ways)
  await endAll({ pid: 5, exitCode: 0, signalCode: null }, false, ways)
  await endAll({ pid: undefined, exitCode: null, signalCode: null }, false, ways)
  assert.deepEqual(ended, ['tree', 'group'])
})

import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as pause } from 'node:timers/promises'
import { checkUp } from '../health.ts'
import { findHome } from '../home.ts'
import { troubles } from './health.ts'

async function checked(script: string, python?: string) {
  const folder = mkdtempSync(join(tmpdir(), 'dodge-'))
  mkdirSync(join(folder, 'builder'))
  writeFileSync(join(folder, 'builder', 'ready.py'), script)
  const notes: string[] = []
  const home = findHome({ DODGE_PROGRAM: folder, DODGE_DATA: folder, DODGE_PYTHON: python ?? process.execPath })
  const check = checkUp(home, (_, text) => notes.push(text))
  while (Object.values(check.read()).includes('checking')) await pause(10)
  return { ...check.read(), notes: notes.join('\n') }
}

const says = (...lines: string[]) => `${lines.map((line) => `console.log(${JSON.stringify(line)})`).join('\n')}\nprocess.exit(0)`

test('a builder with every part is well', async () => {
  const { builder, photos } = await checked(says('builder numpy ok 0.1s', 'done builder', 'photos torch ok 1s', 'done photos'))
  assert.deepEqual([builder, photos], ['ok', 'ok'])
})

test('a missing Windows library stops the photo walls and nothing else', async () => {
  const { builder, photos, notes } = await checked(says('done builder', 'photos torch failed 1s OSError: c10.dll', 'done photos'))
  assert.deepEqual([builder, photos], ['ok', 'failed'])
  assert.match(notes, /c10\.dll/)
})

test('a Python that ends early or is not there is a builder that does not work', async () => {
  const crashed = await checked('console.log("builder numpy ok 1s"); process.exit(3)')
  assert.deepEqual([crashed.builder, crashed.photos], ['failed', 'failed'])
  assert.match(crashed.notes, /ended with 3/)
  const missing = await checked('', '/no/such/python')
  assert.equal(missing.builder, 'failed')
  assert.match(missing.notes, /ENOENT/)
})

test('the map names the part that does not work', () => {
  assert.deepEqual(troubles({ builder: 'ok', photos: 'checking' }), [])
  assert.deepEqual(troubles({ builder: 'ok', photos: 'failed' }), ['Photo walls: not working'])
  assert.deepEqual(troubles({ builder: 'failed', photos: 'failed' }), ['Town builder: not working'])
})

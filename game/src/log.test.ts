import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'
import { clean, listen, openLog } from '../log.ts'

const KEY = 'made-up|key/for tests'
const HOME = 'C:\\Users\\Jo Smith'

test('the key never reaches the log, however it is written', () => {
  for (const text of [KEY, encodeURIComponent(KEY), encodeURI(KEY)]) assert.equal(clean(`a ${text} b`, KEY, HOME), 'a [key] b')
  assert.equal(clean('?access_token=other|one&z=1', '', HOME), '?access_token=[key]&z=1')
  assert.equal(clean('OAuth other|one', '', HOME), 'OAuth [key]')
  assert.equal(clean('MAPILLARY_TOKEN=abc', '', HOME), 'MAPILLARY_TOKEN=[key]')
  assert.equal(clean('MLY|12|ab', '', HOME), '[key]')
})

test('the home path never reaches the log, however it is written', () => {
  for (const text of [HOME, 'C:\\\\Users\\\\Jo Smith', 'c:/users/Jo Smith', 'file:///C:/Users/Jo%20Smith', 'C:\\Users\\JOSMIT~1', '/Users/jo', '/Users/someone else']) {
    const safe = clean(`File "${text}/x.py"`, '', HOME)
    assert.ok(safe.endsWith('~/x.py"'), safe)
    assert.doesNotMatch(safe, /jo|smi|someone/i)
  }
  assert.equal(clean("'D:\\\\People\\\\O'Brien\\\\x'", '', "D:\\People\\O'Brien"), "'~\\\\x'")
})

test('the log keeps a few of each line and does not grow without end', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'dodge-')), 'new', 'log.txt')
  const note = openLog(file, () => KEY, HOME)
  for (let time = 0; time < 50; time++) note('builder', `one\n\ntwo ${KEY}\r\n`)
  const lines = readFileSync(file, 'utf8').trim().split('\n')
  assert.equal(lines.length, 10)
  assert.match(lines[1], /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d builder: two \[key\]$/)
  writeFileSync(file, 'x'.repeat(2_100_000))
  note('page', 'last')
  assert.ok(statSync(file).size < 600_000)
  assert.match(readFileSync(file, 'utf8'), /page: last\n$/)
})

test('a log that cannot be written stops nothing', () => {
  const folder = mkdtempSync(join(tmpdir(), 'dodge-'))
  assert.doesNotThrow(() => openLog(folder, () => KEY)('page', 'x'))
  assert.doesNotThrow(() => openLog(join(folder, 'a.txt'), () => { throw new Error('locked') })('page', 'x'))
})

test('lines are heard whole when they arrive in pieces', async () => {
  const heard: string[] = []
  const stream = new PassThrough()
  listen(stream, (line) => heard.push(line))
  for (const piece of ['on', 'e\ntw', 'o']) stream.write(piece)
  stream.end()
  await new Promise((done) => stream.on('close', done))
  assert.deepEqual(heard, ['one', 'two'])
})

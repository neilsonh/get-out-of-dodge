import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkKey, readKey, writeKey } from '../key.ts'

const KEY = 'MLY|123|abcdef'
const replying = (status: number) => (async () => new Response(null, { status })) as typeof fetch

test('a key is kept for the player and found again', () => {
  const folder = mkdtempSync(join(tmpdir(), 'key-'))
  const file = join(folder, 'deep', '.env')
  try {
    assert.equal(readKey(file), '')
    writeKey(file, KEY)
    assert.equal(readKey(file), KEY)
    if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600)
    writeFileSync(file, 'OTHER=1\r\nMAPILLARY_TOKEN="old"\r\n')
    assert.equal(readKey(file), 'old')
    writeKey(file, KEY)
    assert.equal(readFileSync(file, 'utf8'), `OTHER=1\nMAPILLARY_TOKEN=${KEY}\n`)
  } finally {
    rmSync(folder, { recursive: true })
  }
})

test('a key counts as saved, wrong or not checked', async () => {
  for (const [status, state] of [[200, 'saved'], [404, 'saved'], [401, 'wrong'], [403, 'wrong'], [429, 'offline'], [503, 'offline']] as const) assert.equal(await checkKey(KEY, replying(status)), state)
  assert.equal(await checkKey(KEY, async () => Promise.reject(new TypeError('fetch failed'))), 'offline')
})

test('text that cannot be a key is never sent', async () => {
  const ask = () => assert.fail('sent')
  for (const text of ['', 'short', 'two words here', `${KEY}\nOTHER=1`, 'x'.repeat(301)]) assert.equal(await checkKey(text, ask as unknown as typeof fetch), 'wrong')
})

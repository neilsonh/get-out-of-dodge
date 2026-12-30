import assert from 'node:assert/strict'
import { test } from 'node:test'
import { helperOf, inviteOf, readInvite, roomOf } from './invite.ts'

const helper = 'dodge.someone.workers.dev'

test('an invite carries the code and the helper', () => {
  const invite = inviteOf('ABCDEFGH', helper)
  assert.equal(invite, `ABCD-EFGH@${helper}`)
  assert.deepEqual(readInvite(` ${invite}\n`, ''), { code: 'ABCDEFGH', helper })
  assert.equal(roomOf(helper, 'ABCDEFGH'), `wss://${helper}/room/ABCDEFGH`)
})

test('a code alone goes to the helper used last', () => {
  assert.deepEqual(readInvite('abcd-efgh', helper), { code: 'ABCDEFGH', helper })
  assert.equal(readInvite('abcd-efgh', ''), null)
  assert.equal(readInvite('abcd', helper), null)
})

test('a helper can be pasted as a web address', () => {
  assert.equal(helperOf(` https://Dodge.Someone.workers.dev/ `), helper)
})

test('an invite cannot point anywhere but a Cloudflare helper', () => {
  for (const bad of ['', 'example.com', 'workers.dev', '192.168.1.1', '127.0.0.1:80', 'localhost:3103', `${helper}/other`, `${helper}:8443`, `me:x@${helper}`, `example.com/${helper}`, `example.com#.workers.dev`, '-a.workers.dev']) {
    assert.equal(helperOf(bad), null, bad)
    assert.equal(readInvite(`ABCD-EFGH@${bad}`, helper), null, bad)
  }
  assert.equal(helperOf('127.0.0.1:8799', true), '127.0.0.1:8799')
})

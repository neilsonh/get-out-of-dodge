import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fresh, GUESTS, LETTERS, LINES, LONGEST, named, Room, SHY, type Line } from '../../helper/room.ts'

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function helper() {
  let key: string | null = null
  const lines = new Set<Line & { heard: Record<string, unknown>[] }>()
  const room = new Room(() => [...lines], { key: async () => key, claim: async (one) => void (key = one), wipe: async () => void (key = null) })
  const dial = () => {
    const heard: Record<string, unknown>[] = []
    const line = { note: fresh(0), heard, keep: () => undefined, tell: (letter: unknown) => void heard.push(letter as Record<string, unknown>), end: () => void lines.delete(line) }
    lines.add(line)
    return { line, heard, say: (letter: unknown) => room.hear(line, JSON.stringify(letter)), open: () => lines.has(line), last: () => heard.at(-1) }
  }
  const host = async (n = 1) => {
    const one = dial()
    await one.say({ kind: 'host', id: uuid(n), pass: uuid(100 + n), name: 'Host' })
    return one
  }
  const join = async (n: number, pass = 100 + n) => {
    const one = dial()
    await one.say({ kind: 'join', id: uuid(n), pass: uuid(pass), name: `P${n}` })
    return one
  }
  return { room, dial, host, join, key: () => key }
}

test('a friend only gets in after the host says yes', async () => {
  const { host, join } = helper()
  const boss = await host()
  const friend = await join(2)
  assert.deepEqual(friend.last(), { kind: 'waiting' })
  assert.deepEqual(boss.last(), { kind: 'knock', id: uuid(2), name: 'P2', pass: uuid(102) })
  await friend.say({ kind: 'signal', to: uuid(1), data: 'early' })
  await friend.say({ kind: 'admit', id: uuid(2) })
  assert.equal(boss.last()!.kind, 'knock')
  await boss.say({ kind: 'admit', id: uuid(2) })
  assert.deepEqual(friend.last(), { kind: 'in', host: uuid(1), peers: [uuid(1)] })
  assert.deepEqual(boss.last(), { kind: 'peer', id: uuid(2), host: false })
  await friend.say({ kind: 'signal', to: uuid(1), data: 'hi' })
  assert.deepEqual(boss.last(), { kind: 'signal', from: uuid(2), data: 'hi' })
})

test('a friend the host turns away is cut off', async () => {
  const { host, join } = helper()
  const boss = await host()
  const friend = await join(2)
  await boss.say({ kind: 'deny', id: uuid(2) })
  assert.deepEqual(friend.last(), { kind: 'denied' })
  assert.equal(friend.open(), false)
})

test('a code nobody hosts, or one the host closed, does not work', async () => {
  const { host, join, key } = helper()
  assert.deepEqual((await join(2)).last(), { kind: 'missing' })
  const boss = await host()
  const friend = await join(3)
  await boss.say({ kind: 'close' })
  assert.deepEqual(friend.last(), { kind: 'closed' })
  assert.equal(friend.open(), false)
  assert.equal(key(), null)
  assert.deepEqual((await join(4)).last(), { kind: 'missing' })
})

test('nobody else can take over a code, but the host can come back to it', async () => {
  const { host, join, dial } = helper()
  const boss = await host()
  const friend = await join(2)
  await boss.say({ kind: 'admit', id: uuid(2) })
  const thief = dial()
  await thief.say({ kind: 'host', id: uuid(9), pass: uuid(109), name: '' })
  assert.deepEqual(thief.last(), { kind: 'taken' })
  assert.equal(thief.open(), false)
  const again = dial()
  await again.say({ kind: 'host', id: uuid(5), pass: uuid(101), name: '' })
  assert.equal(boss.open(), false)
  assert.deepEqual(again.last(), { kind: 'in', host: uuid(5), peers: [uuid(2)] })
  assert.deepEqual(friend.last(), { kind: 'peer', id: uuid(5), host: true })
})

test('friends hear when someone leaves, but not when they only reconnect', async () => {
  const { room, host, join } = helper()
  const boss = await host()
  const friend = await join(2)
  await boss.say({ kind: 'admit', id: uuid(2) })
  const { note } = friend.line
  const back = await join(2)
  await boss.say({ kind: 'admit', id: uuid(2) })
  const before = boss.heard.length
  room.left(note)
  assert.equal(boss.heard.length, before)
  back.line.end()
  room.left(back.line.note)
  assert.deepEqual(boss.last(), { kind: 'gone', id: uuid(2) })
})

test('nobody can use the name tag of someone already there', async () => {
  const { host, join } = helper()
  await host()
  const copy = await join(1, 150)
  assert.equal(copy.open(), false)
})

test('the room holds four players and few strangers', async () => {
  const { room, host, join, dial } = helper()
  const boss = await host()
  for (let n = 2; n < 2 + GUESTS; n++) {
    await join(n)
    await boss.say({ kind: 'admit', id: uuid(n) })
  }
  const extra = await join(20)
  await boss.say({ kind: 'admit', id: uuid(20) })
  assert.deepEqual(extra.last(), { kind: 'full' })
  while (room.opens(0)) dial()
  assert.equal(room.opens(0), false)
  assert.equal(room.opens(SHY + 1), true)
  assert.ok(LINES > GUESTS + 1)
})

test('junk, huge letters and chatterboxes are cut off', async () => {
  const { room, dial, host } = helper()
  for (const junk of ['{', 'null', '3', '{"kind":"signal"}', 'x'.repeat(LONGEST + 1), new ArrayBuffer(4)]) {
    const one = dial()
    await room.hear(one.line, junk)
    assert.equal(one.open(), false, String(junk).slice(0, 20))
  }
  const boss = await host()
  for (let i = 0; i <= LETTERS; i++) await boss.say({ kind: 'signal', to: 'x', data: 0 })
  assert.equal(boss.open(), false)
})

test('names are short and plain', () => {
  assert.equal(named('  Sam\n\u0000 the   very long name indeed'), 'Sam the very lon')
  assert.equal(named(4), '')
})

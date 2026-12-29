import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AWAY, coin, Group, LONG, LOST, MISSING, spaced, typed } from './group.ts'
import type { Wire } from './wire.ts'

function street() {
  const lines = new Map<string, (letter: unknown, from: string) => void>()
  let now = 0
  const wire = (id: string): Wire => ({
    id,
    say: (letter, to) => {
      for (const [other, tell] of [...lines]) if (other !== id && (!to || to === other)) tell(JSON.parse(JSON.stringify(letter)), id)
    },
    hear: (tell) => void lines.set(id, tell),
    close: () => void lines.delete(id),
  })
  const join = (id: string, hosting = false, who = 0) => new Group(wire(id), hosting, () => who, () => id.toUpperCase(), () => now)
  return { join, pass: (time: number) => (now += time), wire }
}

const beats = (...groups: Group[]) => [0, 1].forEach(() => groups.forEach((group) => group.beat()))

test('a friend with the code sees the host, the players and where the host is', () => {
  const { join } = street()
  const [host, friend] = [join('h', true, 2), join('a', false, 4)]
  host.stand = { at: 'town', town: 'sonora', label: 'Sonora' }
  beats(host, friend)
  host.beat()
  assert.equal(friend.state, 'in')
  assert.deepEqual(friend.stand, host.stand)
  assert.deepEqual(friend.members, [{ id: 'h', who: 2, name: 'H' }, { id: 'a', who: 4, name: 'A' }])
})

test('a code nobody hosts is missing, and a host who goes quiet is lost', () => {
  const { join, pass } = street()
  const friend = join('a')
  friend.beat()
  assert.equal(friend.state, 'seeking')
  pass(MISSING + 1)
  assert.equal(friend.state, 'missing')
  join('h', true).beat()
  assert.equal(friend.state, 'in')
  pass(LOST + 1)
  assert.equal(friend.state, 'lost')
})

test('the fifth player finds it full until someone leaves', () => {
  const { join } = street()
  const host = join('h', true)
  const friends = ['a', 'b', 'c', 'd'].map((id) => join(id))
  beats(host, ...friends)
  host.beat()
  assert.deepEqual(friends.map(({ state }) => state), ['in', 'in', 'in', 'full'])
  friends[0].leave()
  beats(host, friends[3])
  host.beat()
  assert.equal(friends[3].state, 'in')
})

test('a friend who goes quiet loses the place', () => {
  const { join, pass } = street()
  const [host, friend] = [join('h', true), join('a')]
  beats(host, friend)
  pass(AWAY + 1)
  host.beat()
  assert.equal(host.members.length, 1)
})

test('a town name that is not a town is ignored', () => {
  const { join } = street()
  const [host, friend] = [join('h', true), join('a')]
  host.stand = { at: 'town', town: '../key' }
  beats(host, friend)
  assert.deepEqual(friend.stand, { at: 'map' })
})

test('codes are easy to read out and forgiving to type', () => {
  let i = 0
  const code = coin((most) => (i += 7) % most)
  assert.equal(code.length, LONG)
  assert.equal(typed(` ${code.toLowerCase()}- `), code)
  assert.equal(typed(spaced(code)), code)
})

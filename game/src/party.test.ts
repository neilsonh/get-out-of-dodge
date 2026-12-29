import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Party } from './party.ts'
import { besides, Track, type Pose } from './pose.ts'
import type { Wire } from './wire.ts'

const pose = (x: number, speed = 0): Pose => ({ x, y: 0, z: 0, facing: 0, speed })

function room() {
  const lines = new Map<string, (letter: unknown, from: string) => void>()
  let now = 0
  const wire = (id: string): Wire => ({
    id,
    say: (letter, to) => {
      const sent = JSON.stringify(letter)
      for (const [other, tell] of [...lines]) if (other !== id && (!to || to === other)) tell(JSON.parse(sent), id)
    },
    hear: (tell) => void lines.set(id, tell),
    close: () => void lines.delete(id),
  })
  const join = (id: string, hosting = false, town = 'sonora') => new Party(wire(id), hosting, town, hosting ? 7 : 0, () => now)
  return { wire, join, pass: (time: number) => (now += time), now: () => now, cut: (id: string) => lines.delete(id) }
}

test('a friend joins, and everyone sees everyone else but not themselves', () => {
  const { join, pass, now } = room()
  const [host, one, two] = [join('h', true), join('a'), join('b')]
  for (let i = 0; i < 12; i++) {
    pass(50)
    host.beat(pose(1))
    one.beat(pose(2))
    two.beat(pose(3))
  }
  assert.deepEqual([host.seat, one.seat, two.seat], [0, 1, 2])
  assert.deepEqual([host.others, one.others, two.others], [[1, 2], [0, 2], [0, 1]])
  assert.equal(two.tracks.get(1)!.at(now())!.x, 2)
  assert.equal(one.tracks.get(0)!.at(now())!.x, 1)
})

test('a friend gets the same dice as the host, and keeps the seat while the town loads', () => {
  const { join, pass } = room()
  const [host, one] = [join('h', true), join('a')]
  for (let i = 0; i < 20; i++) {
    pass(1000)
    host.beat(null)
    one.beat(null)
  }
  assert.deepEqual([one.seat, one.seed, one.over], [1, 7, false])
  assert.deepEqual([host.others, one.others], [[], []])
  one.beat(pose(2))
  assert.deepEqual(host.others, [1])
})

test('a fifth player, another town and an old version are turned away', () => {
  const { join, wire } = room()
  const host = join('h', true)
  for (const id of ['a', 'b', 'c']) join(id).beat(pose(0))
  const [late, lost] = [join('d'), join('e', false, 'bozeman')]
  late.beat(pose(0))
  lost.beat(pose(0))
  assert.deepEqual([late.refused, late.seat, lost.refused], ['full', null, 'town'])
  let told: unknown
  const old = wire('f')
  old.hear((letter) => (told = letter))
  old.say({ kind: 'join', town: 'sonora', edition: 0 })
  assert.deepEqual(told, { kind: 'no', why: 'edition' })
  assert.equal(host.over, false)
})

test('someone who leaves or goes quiet disappears, and their seat opens up', () => {
  const { join, pass, cut } = room()
  const [host, one, two] = [join('h', true), join('a'), join('b')]
  const beat = (...all: Party[]) => all.forEach((party) => party.beat(pose(0)))
  beat(one, two, one, two, host)
  one.leave()
  beat(host)
  assert.deepEqual([host.others, two.others], [[2], [0]])
  const next = join('c')
  beat(next)
  assert.equal(next.seat, 1)
  cut('b')
  for (let i = 0; i < 45; i++) (pass(500), beat(next, host))
  assert.deepEqual(host.others, [1])
})

test('the game ends for friends when the host leaves or drops out', () => {
  const { join, pass, cut } = room()
  const [host, one] = [join('h', true), join('a')]
  one.beat(pose(0))
  host.leave()
  assert.equal(one.over, true)
  const other = room()
  const [silent, two] = [other.join('h', true), other.join('a')]
  two.beat(pose(0))
  other.cut('h')
  other.pass(60000)
  two.beat(pose(0))
  assert.equal(two.over, false)
  for (let i = 0; i < 45; i++) (other.pass(500), two.beat(pose(0)))
  assert.deepEqual([two.over, silent.over], [true, false])
  pass(0)
  cut('a')
})

test('broken letters and strangers are ignored', () => {
  const { join, wire, now } = room()
  const [host, one] = [join('h', true), join('a')]
  one.beat(pose(4))
  one.beat(pose(4))
  host.beat(pose(1))
  const stranger = wire('x')
  for (const letter of [null, 5, 'hi', {}, { kind: 'all', sent: 99, poses: [[0, pose(50)]] }, { kind: 'here', sent: 99, pose: pose(50) }, { kind: 'bye' }]) stranger.say(letter)
  wire('a').say({ kind: 'here', sent: 100, pose: { ...pose(0), x: null } })
  assert.equal(host.tracks.get(1)!.at(now())!.x, 4)
  assert.equal(one.tracks.get(0)!.at(now())!.x, 1)
  assert.equal(one.over, false)
})

test('movement between two letters is smooth even when they come unevenly', () => {
  const track = new Track()
  const late = [40, 70, 45, 90, 40, 60, 85, 42, 40, 75]
  const letters = Array.from({ length: 60 }, (_, i) => ({ sent: i * 50, at: i * 50 + late[i % late.length] }))
  const seen: number[] = []
  let next = 0
  for (let now = 0; now < 2900; now += 16) {
    while (next < letters.length && letters[next].at <= now) track.add(letters[next].sent, pose((letters[next++].sent / 1000) * 5, 5), now)
    if (now > 600) seen.push(track.at(now)!.x)
  }
  const steps = seen.slice(1).map((x, i) => x - seen[i])
  assert.ok(Math.min(...steps) > 0.06 && Math.max(...steps) < 0.1, `${Math.min(...steps)} ${Math.max(...steps)}`)
})

test('turning goes the short way round, and a long jump is not walked', () => {
  const track = new Track()
  track.add(0, { ...pose(0), facing: 3.1 }, 0)
  track.add(100, { ...pose(0), facing: -3.1 }, 100)
  assert.ok(Math.abs(track.at(150)!.facing) > 3.1)
  track.add(200, pose(90), 200)
  assert.equal(track.at(210)!.x, 90)
})

test('friends start side by side', () => {
  const spots = [1, 2, 3].map((seat) => besides([10, 10], [0, 78], seat))
  assert.deepEqual(spots.map(([, z]) => z), [10, 10, 10])
  assert.deepEqual(spots.map(([x]) => x.toFixed(1)), ['8.6', '11.4', '7.2'])
})

test('a slow start is caught up within a second or two', () => {
  const track = new Track()
  const letters = Array.from({ length: 90 }, (_, i) => ({ sent: i * 50, at: Math.max(2000, i * 50 + 40) }))
  let next = 0
  for (let now = 2000; now < 4400; now += 16) {
    while (next < letters.length && letters[next].at <= now) track.add(letters[next].sent, pose((letters[next++].sent / 1000) * 5, 5), now)
  }
  assert.ok(Math.abs(track.at(4400)!.x - (4400 - 140) / 200) < 0.4, `${track.at(4400)!.x}`)
})

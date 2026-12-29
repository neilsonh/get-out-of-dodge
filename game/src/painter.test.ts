import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { test } from 'node:test'
import { arriving, Painter, type Page } from '../painter.ts'
import type { News } from './roam.ts'

const wall = (building: number, stamp: number) => ({ building, edge: 0, stamp }) as unknown as News['walls'][number]
const news = (walls: News['walls'], tones = {}) => JSON.stringify({ walls, tones })

function studio(script: string, silence?: number) {
  const [started, told]: [ChildProcess[], News[]] = [[], []]
  let heard = Promise.withResolvers<void>()
  const start = () => {
    const child = spawn('/bin/sh', ['-c', script], { detached: true, stdio: ['pipe', 'pipe', 'ignore'] })
    started.push(child)
    return child
  }
  const painter = new Painter(
    start,
    (some) => {
      told.push(some)
      heard.resolve()
      heard = Promise.withResolvers()
    },
    silence,
  )
  return { painter, started, told, next: () => heard.promise }
}

function page() {
  const sent: News[] = []
  return { sent, send: (_: string, some: News) => void sent.push(some) } satisfies Page & { sent: News[] }
}

const here = { town: 'sonora', x: 12, z: -40, room: 1 as const }

test('one painter follows the player and passes its pictures on', { timeout: 5000 }, async () => {
  const { painter, started, told, next } = studio(`read spot; echo '${news([wall(4, 1)], { 4: { color: '#aabbcc' } })}'; cat > /dev/null`)
  const news1 = next()
  painter.near(here, page())
  painter.near(here, page())
  await news1
  assert.equal(started.length, 1)
  assert.deepEqual(told, [{ town: 'sonora', walls: [wall(4, 1)], tones: { 4: { color: '#aabbcc' } } }])
  await painter.stop()
  assert.throws(() => process.kill(started[0].pid!, 0))
})

test('the painter is told where the player is in its own directions, and how much room the game leaves it', { timeout: 5000 }, async () => {
  const { painter, told, next } = studio(`read east north room; echo '{"walls":[],"tones":{"'$east:$north:$room'":{"color":"x"}}}'; cat > /dev/null`)
  const first = next()
  painter.near(here, page())
  await first
  assert.deepEqual(Object.keys(told[0].tones), ['12.0:40.0:1'])
  await painter.stop()
})

test('a page that opens later is told once what was painted before it', { timeout: 5000 }, async () => {
  const { painter, next } = studio(`echo '${news([wall(4, 1)])}'; echo '${news([wall(4, 2), wall(5, 2)])}'; cat > /dev/null`)
  const [early, late] = [page(), page()]
  const first = next()
  painter.near(here, early)
  await first
  await new Promise((done) => setTimeout(done, 100))
  painter.near(here, late)
  painter.near(here, late)
  assert.deepEqual(early.sent, [])
  assert.deepEqual(late.sent, [{ town: 'sonora', walls: [wall(4, 2), wall(5, 2)], tones: {} }])
  await painter.stop()
})

test('painting stops when nobody plays, and moves when another town is played', { timeout: 5000 }, async () => {
  const { painter, started } = studio('cat > /dev/null', 200)
  painter.near(here, page())
  painter.near({ ...here, town: 'bozeman' }, page())
  assert.equal(started.length, 2)
  await Promise.all(started.map((child) => child.exitCode ?? once(child, 'close')))
})

test('a painter that ended is not started again right away', { timeout: 5000 }, async () => {
  const { painter, started } = studio('exit 0')
  painter.near(here, page())
  await once(started[0], 'close')
  painter.near(here, page())
  assert.equal(started.length, 1)
})

test('a painter gets ready while the page loads and is told of the player later', { timeout: 5000 }, async () => {
  const { painter, started, told, next } = studio(`read east north room; echo '{"walls":[],"tones":{"'$east:$north:$room'":{"color":"x"}}}'; cat > /dev/null`)
  painter.warm(here.town)
  await new Promise((done) => setTimeout(done, 100))
  assert.deepEqual(told, [])
  const first = next()
  painter.near(here, page())
  await first
  assert.equal(started.length, 1)
  assert.deepEqual(Object.keys(told[0].tones), ['12.0:40.0:1'])
  await painter.stop()
})

test('a painter that got ready for a page that never came stops', { timeout: 5000 }, async () => {
  const { painter, started } = studio('cat > /dev/null', 200)
  painter.warm(here.town)
  assert.equal(started.length, 1)
  await once(started[0], 'close')
})

test('only a page someone plays on gets a painter ready', () => {
  assert.equal(arriving('/?town=sonora'), 'sonora')
  assert.equal(arriving('/?town=sonora&x=4&z=9'), 'sonora')
  assert.equal(arriving('/?town=sonora&bench&paint'), 'sonora')
  for (const url of ['/', '/sonora/town.json', '/?town=sonora&bench&1', '/?town=sonora&speed', '/?town=sonora&eye=1,2,3', '/?town=sonora&drawn', '/desk/places?town=sonora']) assert.equal(arriving(url), null)
})

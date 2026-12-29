import type * as THREE from 'three'
import type { Shop } from './doors'
import type { Game } from './game'
import type { Look } from './look'
import type { Player } from './player'
import type { Way } from './routes'
import type { Stop } from './strolls'
import { LATE, none, rows, seeded, slow as slowest, stages, type Cause, type Frame } from './tally'
import type { Point } from './town'

const STAGES = ['files', 'ground', 'streets', 'buildings', 'shops', 'game', 'pictures', 'shaders']
const CALLS: Partial<Record<Cause, string[]>> = {
  pictures: ['texImage2D', 'texSubImage2D', 'texStorage2D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'generateMipmap'],
  shapes: ['bufferData', 'bufferSubData'],
  shaders: ['shaderSource', 'compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getShaderInfoLog', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation'],
}
const [RUN, DRIVE] = [7, 15]
const [SETTLE, NEARBY, ROUND, WALK] = [90, 45, 6, 60]
const PARTS = ['walk', 'shop', 'box', 'round', 'drive']
const [MB, MENU] = [1e6, 2]

interface World {
  town: string
  renderer: THREE.WebGLRenderer
  game: Game
  player: Player
  look: Look
  supply: { spend: (gap: number, resting: boolean) => void }
  menu: HTMLDialogElement
  shops: Shop[]
  walks: Stop[]
  ways: Way[]
  tick: (now: number) => void
  only: string[]
}

type Step = (seconds: number) => void

function weigh(given: unknown[]) {
  const sent = given.find((one) => ArrayBuffer.isView(one) || one instanceof ArrayBuffer) as ArrayBufferView | undefined
  const drawn = given.find((one) => one instanceof ImageBitmap || one instanceof HTMLCanvasElement || one instanceof HTMLImageElement) as { width: number; height: number } | undefined
  return sent ? sent.byteLength : drawn ? drawn.width * drawn.height * 4 : 0
}

function nearest<T extends { x: number; z: number }>(spots: T[], x: number, z: number) {
  return spots.reduce((best, spot, i) => (Math.hypot(spot.x - x, spot.z - z) < Math.hypot(spots[best].x - x, spots[best].z - z) ? i : best), 0)
}

function* along(points: Iterable<Point>, pace: number): Generator<{ x: number; z: number; turn: number }, void, number> {
  let from: Point | null = null
  let gone = 0
  let delta = 0
  for (const to of points) {
    if (!from) {
      from = to
      continue
    }
    const long = Math.hypot(to[0] - from[0], to[1] - from[1])
    const turn = Math.atan2(to[0] - from[0], to[1] - from[1])
    while (long && gone < long) {
      const share = gone / long
      delta = yield { x: from[0] + (to[0] - from[0]) * share, z: from[1] + (to[1] - from[1]) * share, turn }
      gone += pace * delta
    }
    gone -= long
    from = to
  }
}

function* strolling(walks: Stop[], first: number): Generator<Point> {
  const visits = new Map<number, number>()
  let at = first
  for (;;) {
    yield [walks[at].x, walks[at].z]
    visits.set(at, (visits.get(at) ?? 0) + 1)
    if (!walks[at].next.length) return
    at = walks[at].next.reduce((best, one) => ((visits.get(one) ?? 0) < (visits.get(best) ?? 0) ? one : best))
  }
}

function* driving(ways: Way[], first: number): Generator<Point> {
  const visits = new Map<number, number>()
  let at = first
  for (;;) {
    yield* ways[at].points
    visits.set(at, (visits.get(at) ?? 0) + 1)
    if (!ways[at].next.length) return
    at = ways[at].next.reduce((best, one) => ((visits.get(one) ?? 0) < (visits.get(best) ?? 0) ? one : best))
  }
}

const { port1, port2 } = new MessageChannel()

async function wait(until: number) {
  do await new Promise((done) => {
    port1.onmessage = done
    port2.postMessage(0)
  })
  while (performance.now() < until)
}

export async function measure({ town, renderer, game, player, look, supply, menu, shops, walks, ways, tick, only }: World) {
  const chosen = only.length ? only : PARTS
  const marks = stages(performance.getEntriesByType('mark'), STAGES)
  const { fleet, pockets, box } = game
  const context = renderer.getContext()
  const pixel = new Uint8Array(4)
  let spent = none()
  let inner = 0
  let sent = 0
  const timed = <T>(cause: Cause, work: () => T) => {
    const [from, before] = [performance.now(), inner]
    const result = work()
    const took = performance.now() - from
    spent[cause] += took - (inner - before)
    inner = before + took
    return result
  }
  const watch = (owner: object, name: string, cause: Cause, weighed = false) => {
    const own = owner as Record<string, (...given: unknown[]) => unknown>
    const usual = own[name].bind(owner)
    own[name] = (...given) => {
      if (weighed) sent += weigh(given)
      return timed(cause, () => usual(...given))
    }
  }
  for (const [cause, names] of Object.entries(CALLS)) for (const name of names) if (name in context) watch(context, name, cause as Cause, name.startsWith('buffer') || name.includes('Image'))
  watch(supply, 'spend', 'guns')
  watch(game, 'update', 'game')
  watch(look, 'render', 'drawing')

  const frames: Frame[] = []
  let clock = performance.now()
  const frame = async (part: string | null) => {
    const from = performance.now()
    inner = 0
    const programs = renderer.info.programs!.length
    clock += LATE
    pockets.health = 100
    tick(clock)
    timed('gpu', () => context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel))
    const drawn = performance.now()
    spent.other += Math.max(0, drawn - from - inner)
    const rest = Math.max(0, LATE - (drawn - from))
    const [counted, before] = [inner, { ...spent }]
    await wait(drawn + rest)
    const over = performance.now() - drawn - rest
    const known = inner - counted
    const late = over > LATE / 2 ? over : 0
    if (late) spent.arrivals += Math.max(0, late - known)
    else spent = before
    if (part) frames.push({ part, ms: drawn - from + late, spent, sent: sent / MB, programs: renderer.info.programs!.length - programs })
    sent = 0
    spent = none()
  }
  const during = async (part: string | null, seconds: number, step: Step = () => undefined) => {
    for (let i = 0; i < seconds * 60; i++) {
      step(LATE / 1000)
      await frame(part)
    }
  }
  const place = ({ x, z, turn }: { x: number; z: number; turn: number }) => {
    player.position.x = x
    player.position.z = z
    const off = turn + Math.PI - player.yaw
    player.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * 0.12
  }
  const follow = (path: ReturnType<typeof along>, set: (at: { x: number; z: number; turn: number }) => void): Step => (seconds) => {
    const { value } = path.next(seconds)
    if (value) set(value)
  }

  pockets.money = 1e6
  Math.random = seeded(2)
  menu.showModal()
  await during(null, MENU)
  menu.close()
  await during(null, SETTLE / 60)
  if (chosen.includes('walk')) {
    await during('still', 3)
    await during('turn', 4, (seconds) => (player.yaw += (Math.PI / 2) * seconds))
  }
  if (chosen.includes('walk') && walks.length) {
    player.keys.add('KeyW').add('ShiftLeft')
    await during('run', 20, follow(along(strolling(walks, nearest(walks, player.position.x, player.position.z)), RUN), place))
    player.keys.clear()
  }

  const { x, z } = player.position
  const shop = shops.filter(({ goods }) => goods.some(({ gun }) => gun)).map((one) => ({ one, x: one.door[0], z: one.door[1] })).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]
  if (chosen.includes('shop') && shop) {
    const [out, turn] = [shop.one.out, Math.atan2(-shop.one.out[0], -shop.one.out[1])]
    const off = (away: number): Point => [shop.x + out[0] * away, shop.z + out[1] * away]
    place({ x: off(NEARBY)[0], z: off(NEARBY)[1], turn })
    player.yaw = turn + Math.PI
    await during(null, SETTLE / 60)
    await during('to shop', 6, follow(along([off(NEARBY), off(1)], RUN), place))
    game.browse(true)
    await during('shop', 3)
    for (const { gun } of shop.one.goods) if (gun) pockets.take(gun)
    game.browse(false)
    await during('buy', 2)
    for (let i = 0; i < 4; i++) {
      game.swap()
      await during('swap', 1)
    }
  }

  if (chosen.includes('box') && box.body.visible) {
    const { field } = game['world']
    Math.random = seeded(4)
    box['move']([player.position.x, player.position.z])
    const spokes = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8).map((angle) => {
      const off = (away: number): Point => [box.at[0] + Math.sin(angle) * away, box.at[1] + Math.cos(angle) * away]
      return { off, angle, solid: Array.from({ length: WALK }, (_, i) => off(i + 1)).filter(([x, z]) => field.solid(x, z)).length }
    })
    const { off, angle } = spokes.reduce((best, one) => (one.solid < best.solid ? one : best))
    const turn = angle + Math.PI
    Object.assign(box, { luck: seeded(3)() })
    place({ x: off(WALK)[0], z: off(WALK)[1], turn })
    player.yaw = turn + Math.PI
    await during(null, SETTLE / 60)
    await during('to box', (WALK - 1.5) / RUN, follow(along([off(WALK), off(1.5)], RUN), place))
    Math.random = seeded(3)
    game.use()
    await during('box', 4.5)
    game.use()
    await during('box', 1.5)
  }

  if (chosen.includes('round')) {
    game.rounds.round = ROUND
    game.begin()
    await during('round', 20, (seconds) => {
      const [target] = game.targets()
      if (target) player.look(target.yaw * 0.2, target.pitch * 0.2)
      else player.yaw += seconds
      pockets.refill()
      game.trigger(Boolean(target) && Math.floor(clock / 300) % 2 === 0)
      if (pockets.held && !pockets.loaded[pockets.held]) game.reload()
    })
    game.trigger(false)
  }

  if (chosen.includes('drive') && ways.length) {
    const starts = ways.map(({ points: [[x, z]] }) => ({ x, z }))
    const first = nearest(starts, player.position.x, player.position.z)
    const [[ax, az], [bx, bz]] = ways[first].points
    game['board'](fleet.adopt({ design: 0, color: '#8a8f96', x: ax, z: az, angle: Math.atan2(bx - ax, bz - az), long: 4.6, half: 0.95 }))
    await during(null, SETTLE / 60)
    await during('drive', 25, follow(along(driving(ways, first), DRIVE), ({ x, z, turn }) => {
      fleet.at.x = x
      fleet.at.z = z
      fleet.turn = turn
      fleet.speed = DRIVE
      if (fleet.driving) fleet.driving.gas = 50
    }))
  }

  const total = marks.reduce((sum, { ms }) => sum + ms, 0)
  const report = { town, guns: shop?.one.goods.flatMap(({ gun }) => gun ?? []), box: box.prize, at: box.at.map(Math.round), load: Object.fromEntries([...marks.map(({ name, ms }) => [name, Math.round(ms)]), ['total', Math.round(total)]]), frames: rows(frames), slow: slowest(frames) }
  show(report)
  Object.assign(window, { speed: { ...report, all: frames } })
  document.title = `speed ${Math.round(total)} ms`
}

function show({ town, load, frames, slow }: { town: string; load: Record<string, number>; frames: ReturnType<typeof rows>; slow: ReturnType<typeof slowest> }) {
  const line = (...cells: (string | number)[]) => cells.map((cell, i) => (i ? String(typeof cell === 'number' ? cell.toFixed(1) : cell).padStart(10) : String(cell).padEnd(12))).join('')
  const sheet = document.createElement('pre')
  sheet.textContent = [
    town,
    '',
    line('load', 'ms'),
    ...Object.entries(load).map(([name, ms]) => line(name, String(ms))),
    '',
    line('part', 'frames', 'median', '99%', 'slowest', 'late'),
    ...frames.map(({ part, frames, median, most, worst, late }) => line(part, String(frames), median, most, worst, String(late))),
    '',
    line('slow frame', 'part', 'ms', 'cause', 'extra', 'MB', 'shaders'),
    ...slow.map(({ at, part, ms, cause, extra, sent, programs }) => line(at, part, ms, cause, extra, sent, String(programs))),
  ].join('\n')
  sheet.style.cssText = 'position:fixed;inset:0;z-index:99;margin:0;padding:24px;overflow:auto;background:#111;color:#eee;font:13px/1.5 ui-monospace,monospace;user-select:text'
  document.body.append(sheet)
  console.log(sheet.textContent)
}

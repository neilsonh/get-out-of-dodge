import type { ChildProcess } from 'node:child_process'
import { setTimeout as pause } from 'node:timers/promises'
import { endGroup } from './ending.ts'
import type { News, Whereabouts } from './src/roam.ts'

const SILENCE = 60_000
const GRACE = 10_000
const REST = 30_000

export interface Page {
  send: (name: string, news: News) => void
}

interface Work {
  town: string
  child: ChildProcess
  walls: Map<string, News['walls'][number]>
  tones: News['tones']
  told: WeakSet<Page>
  over: Promise<void>
  quiet?: NodeJS.Timeout
}

const STILL = ['bench', 'speed', 'eye', 'drawn', 'hand']

export function arriving(url: string) {
  const { pathname, searchParams } = new URL(url, 'http://desk')
  const watched = searchParams.has('paint') && !['eye', 'drawn', 'hand'].some((name) => searchParams.has(name))
  return pathname === '/' && (watched || !STILL.some((name) => searchParams.has(name))) ? searchParams.get('town') : null
}

export class Painter {
  private work: Work | null = null
  private closing = new Map<string, Promise<void>>()
  private rested = new Map<string, number>()
  private start: (town: string) => ChildProcess
  private tell: (news: News) => void
  private silence: number

  constructor(start: (town: string) => ChildProcess, tell: (news: News) => void, silence = SILENCE) {
    this.start = start
    this.tell = tell
    this.silence = silence
  }

  warm(town: string) {
    if (this.work && this.work.town !== town) void this.stop()
    this.work ??= this.begin(town)
    if (this.work) this.expire(this.work)
    return this.work
  }

  near({ town, x, z, room }: Whereabouts, page: Page) {
    const work = this.warm(town)
    if (!work) return
    if (!work.told.has(page)) {
      work.told.add(page)
      if (work.walls.size) page.send('desk:walls', { town, walls: [...work.walls.values()], tones: work.tones })
    }
    work.child.stdin?.write(`${x.toFixed(1)} ${(-z).toFixed(1)} ${room}\n`)
  }

  private expire(work: Work) {
    clearTimeout(work.quiet)
    work.quiet = setTimeout(() => void this.stop(), this.silence)
  }

  async stop() {
    const { work } = this
    this.work = null
    if (work) this.closing.set(work.town, this.close(work))
    await Promise.all(this.closing.values())
  }

  private async close({ town, child, over, quiet }: Work) {
    clearTimeout(quiet)
    child.stdin?.end()
    await Promise.race([over, pause(GRACE)])
    if (child.pid) await endGroup(child.pid)
    this.closing.delete(town)
  }

  private begin(town: string): Work | null {
    if (this.closing.has(town) || Date.now() < (this.rested.get(town) ?? 0)) return null
    const child = this.start(town)
    const { promise: over, resolve: finish } = Promise.withResolvers<void>()
    const work: Work = { town, child, walls: new Map(), tones: {}, told: new WeakSet(), over }
    let heard = ''
    child.stdin?.on('error', () => undefined)
    child.stdout?.on('data', (piece) => {
      const lines = (heard + piece).split('\n')
      heard = lines.pop()!
      for (const line of lines) this.hear(work, JSON.parse(line))
    })
    const end = () => {
      this.rested.set(town, Date.now() + REST)
      if (this.work === work) {
        clearTimeout(work.quiet)
        this.work = null
      }
      finish()
    }
    child.on('error', end)
    child.on('close', end)
    return work
  }

  private hear(work: Work, { walls, tones }: Omit<News, 'town'>) {
    for (const wall of walls) work.walls.set(`${wall.building}:${wall.edge}`, wall)
    Object.assign(work.tones, tones)
    this.tell({ town: work.town, walls, tones })
  }
}

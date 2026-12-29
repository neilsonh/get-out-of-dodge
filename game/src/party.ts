import { readPose, Track, type Pose } from './pose.ts'
import type { Wire } from './wire.ts'

export const SEATS = 4
export const EDITION = 1
export const EVERYONE = -1
const [ASK, SILENT, STALLED] = [1000, 20000, 500]

export type Refusal = 'full' | 'town' | 'edition'

type Letter =
  | { kind: 'join'; town: string; edition: number }
  | { kind: 'seat'; seat: number; seed: number }
  | { kind: 'no'; why: Refusal }
  | { kind: 'here'; sent: number; pose: Pose | null; self?: unknown }
  | { kind: 'all'; sent: number; poses: [seat: number, pose: Pose, self?: unknown][]; news?: unknown }
  | { kind: 'deed'; deed: unknown; to?: number; by?: number }
  | { kind: 'bye' }

interface Guest {
  id: string
  heard: number
  pose: Pose | null
  self?: unknown
}

const REASONS: Refusal[] = ['full', 'town', 'edition']
const seated = (seat: unknown): seat is number => Number.isInteger(seat) && (seat as number) >= 0 && (seat as number) < SEATS

export class Party {
  seat: number | null
  refused: Refusal | null = null
  over = false
  seed: number
  readonly tracks = new Map<number, Track>()
  readonly selves = new Map<number, unknown>()
  onDeed: (deed: unknown, seat: number) => void = () => undefined
  check: (deed: unknown) => unknown = (deed) => deed
  onNews: (news: unknown, sent: number, now: number) => void = () => undefined
  private guests = new Map<number, Guest>()
  private host: string | null = null
  private heard = 0
  private awake = 0
  private beaten: number | null = null
  private asked = -Infinity
  readonly hosting: boolean
  private wire: Wire
  private town: string
  private clock: () => number

  constructor(wire: Wire, hosting: boolean, town: string, seed = 0, clock: () => number = () => performance.now()) {
    this.wire = wire
    this.hosting = hosting
    this.town = town
    this.seed = seed
    this.clock = clock
    this.seat = hosting ? 0 : null
    wire.hear((letter, from) => {
      if (typeof letter === 'object' && letter !== null) (hosting ? this.serve(letter as Letter, from) : this.follow(letter as Letter, from))
    })
  }

  get others() {
    return [...this.tracks.keys()].sort((a, b) => a - b)
  }

  private say(letter: Letter, to?: string) {
    this.wire.say(letter, to)
  }

  private free() {
    for (let seat = 1; seat < SEATS; seat++) if (!this.guests.has(seat)) return seat
    return null
  }

  private admit({ town, edition }: { town: string; edition: number }, id: string) {
    const known = [...this.guests].find(([, guest]) => guest.id === id)
    const seat = known ? known[0] : this.free()
    const why: Refusal | null = edition !== EDITION ? 'edition' : town !== this.town ? 'town' : seat === null ? 'full' : null
    if (why || seat === null) return this.say({ kind: 'no', why: why ?? 'full' }, id)
    if (!known) this.guests.set(seat, { id, heard: this.awake, pose: null })
    this.say({ kind: 'seat', seat, seed: this.seed }, id)
  }

  private serve(letter: Letter, from: string) {
    if (letter.kind === 'join') return this.admit(letter, from)
    const found = [...this.guests].find(([, guest]) => guest.id === from)
    if (!found) return
    const [seat, guest] = found
    if (letter.kind === 'bye') return this.drop(seat)
    if (letter.kind === 'deed') return this.pass(letter.deed, letter.to ?? 0, seat)
    if (letter.kind !== 'here' || !Number.isFinite(letter.sent)) return
    guest.heard = this.awake
    const pose = readPose(letter.pose)
    if (!pose) return
    guest.pose = pose
    guest.self = letter.self
    this.selves.set(seat, letter.self)
    this.track(seat).add(letter.sent, pose, this.clock())
  }

  private follow(letter: Letter, from: string) {
    if (this.host && from !== this.host) return
    if (letter.kind === 'no' && this.seat === null && REASONS.includes(letter.why)) this.refused = letter.why
    if (letter.kind === 'seat' && this.seat === null && seated(letter.seat) && Number.isSafeInteger(letter.seed)) {
      this.seat = letter.seat
      this.seed = letter.seed
      this.host = from
      this.heard = this.awake
    }
    if (from !== this.host) return
    if (letter.kind === 'bye') this.end()
    if (letter.kind === 'deed') this.onDeed(letter.deed, seated(letter.by) ? letter.by : 0)
    if (letter.kind !== 'all' || !Number.isFinite(letter.sent) || !Array.isArray(letter.poses)) return
    this.heard = this.awake
    const here = new Set<number>()
    for (const [seat, given, self] of letter.poses.slice(0, SEATS)) {
      const pose = readPose(given)
      if (!seated(seat) || !pose || seat === this.seat) continue
      here.add(seat)
      this.track(seat).add(letter.sent, pose, this.clock())
      this.selves.set(seat, self)
    }
    for (const seat of this.tracks.keys()) if (!here.has(seat)) this.tracks.delete(seat)
    if (letter.news !== undefined) this.onNews(letter.news, letter.sent, this.clock())
  }

  private pass(given: unknown, to: number, by: number) {
    const deed = this.check(given)
    if (deed === null) return
    if (to <= 0) this.onDeed(deed, by)
    if (to === EVERYONE) for (const seat of this.guests.keys()) if (seat !== by) this.relay(deed, seat, by)
    if (to > 0) this.relay(deed, to, by)
  }

  private relay(deed: unknown, to: number, by: number) {
    const guest = this.guests.get(to)
    if (guest) this.say({ kind: 'deed', deed, by }, guest.id)
  }

  tell(deed: unknown, seat?: number) {
    if (this.over || this.seat === null) return
    if (!this.hosting) return this.say({ kind: 'deed', deed, to: seat || undefined }, this.host!)
    for (const to of seat === undefined || seat === EVERYONE ? this.guests.keys() : [seat]) this.relay(deed, to, 0)
  }

  private track(seat: number) {
    if (!this.tracks.has(seat)) this.tracks.set(seat, new Track())
    return this.tracks.get(seat)!
  }

  private drop(seat: number) {
    this.guests.delete(seat)
    this.tracks.delete(seat)
    this.selves.delete(seat)
  }

  private end() {
    this.over = true
    this.tracks.clear()
  }

  beat(pose: Pose | null, self?: unknown, news?: () => unknown) {
    if (this.over || this.refused) return
    const now = this.clock()
    this.awake += Math.min(STALLED, now - (this.beaten ?? now))
    this.beaten = now
    if (this.hosting) {
      for (const [seat, { heard }] of this.guests) if (this.awake - heard > SILENT) this.drop(seat)
      const poses = [...this.guests].flatMap(([seat, guest]): [number, Pose, unknown][] => (guest.pose ? [[seat, guest.pose, guest.self]] : []))
      if (this.guests.size) this.say({ kind: 'all', sent: now, poses: pose ? [[0, pose, self], ...poses] : poses, news: news?.() })
      return
    }
    if (this.seat !== null) {
      if (this.awake - this.heard > SILENT) return this.end()
      return this.say({ kind: 'here', sent: now, pose, self }, this.host!)
    }
    if (now - this.asked < ASK) return
    this.asked = now
    this.say({ kind: 'join', town: this.town, edition: EDITION })
  }

  leave() {
    if (this.over) return
    this.say({ kind: 'bye' }, this.host ?? undefined)
    this.end()
    this.wire.close()
  }
}

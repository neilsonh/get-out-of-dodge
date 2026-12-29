import { known } from './characters.ts'
import type { Ask, Piece } from './courier.ts'
import { EDITION, SEATS } from './party.ts'
import type { Pack } from './trip.ts'
import type { Wire } from './wire.ts'

export type Trip = Pick<Pack, 'here' | 'promise' | 'start' | 'stage'>

export interface Stand {
  at: 'map' | 'building' | 'town' | 'crossed'
  label?: string
  share?: number
  town?: string
  full?: boolean
  stamp?: string
  trip?: Trip
}

export interface Member {
  id: string
  who: number
  name: string
}

type Letter =
  | { kind: 'hello'; who: number; name: string; edition: number }
  | { kind: 'stand'; stand: Stand; members: Member[]; edition: number }
  | { kind: 'bye' }
  | Ask
  | Piece

export type State = 'seeking' | 'missing' | 'full' | 'edition' | 'lost' | 'in'

export const [MISSING, LOST, AWAY] = [6000, 25000, 4000]
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const LONG = 8
const TOWN = /^[a-z0-9]+(-[a-z0-9]+)*$/
const plain = (name: unknown) => (typeof name === 'string' ? name.slice(0, 16) : '')
const PLACES = ['map', 'building', 'town', 'crossed']

export const coin = (dice: (most: number) => number) => Array.from({ length: LONG }, () => LETTERS[dice(LETTERS.length)]).join('')
export const typed = (text: string) => [...text.toUpperCase()].filter((letter) => LETTERS.includes(letter)).join('').slice(0, LONG)
export const spaced = (code: string) => (code.length > LONG / 2 ? `${code.slice(0, LONG / 2)}-${code.slice(LONG / 2)}` : code)

export class Group {
  stand: Stand = { at: 'map' }
  members: Member[] = []
  onWant: (town: string, part: number, from: string) => void = () => undefined
  onPiece: (piece: Piece) => void = () => undefined
  readonly hosting: boolean
  private wire: Wire
  private who: () => number
  private name: () => string
  private clock: () => number
  private began: number
  private heard: number | null = null
  private host: string | null = null
  private wrong = false
  private guests = new Map<string, { who: number; name: string; heard: number }>()

  constructor(wire: Wire, hosting: boolean, who: () => number, name: () => string = () => '', clock: () => number = () => performance.now()) {
    this.wire = wire
    this.hosting = hosting
    this.who = who
    this.name = name
    this.clock = clock
    this.began = clock()
    wire.hear((letter, from) => {
      if (typeof letter === 'object' && letter !== null) (hosting ? this.serve(letter as Letter, from) : this.follow(letter as Letter, from))
    })
  }

  get state(): State {
    if (this.hosting) return 'in'
    const now = this.clock()
    if (this.wrong) return 'edition'
    if (this.heard === null) return now - this.began > MISSING ? 'missing' : 'seeking'
    if (now - this.heard > LOST) return 'lost'
    const listed = this.members.some(({ id }) => id === this.wire.id)
    return this.stand.full || (!listed && this.members.length >= SEATS) ? 'full' : 'in'
  }

  private serve(letter: Letter, from: string) {
    if (letter.kind === 'bye') return void this.guests.delete(from)
    if (letter.kind === 'want' && this.guests.has(from) && typeof letter.town === 'string') return this.onWant(letter.town, letter.part, from)
    if (letter.kind !== 'hello' || letter.edition !== EDITION) return
    if (!this.guests.has(from) && this.guests.size >= SEATS - 1) return
    this.guests.set(from, { who: known(letter.who) ? letter.who : 0, name: plain(letter.name), heard: this.clock() })
  }

  private follow(letter: Letter, from: string) {
    if (letter.kind === 'piece' && from === this.host) return this.onPiece(letter)
    if (letter.kind !== 'stand' || (this.host && from !== this.host)) return
    this.wrong = letter.edition !== EDITION
    if (this.wrong || typeof letter.stand !== 'object' || letter.stand === null || !PLACES.includes(letter.stand.at) || (letter.stand.town !== undefined && !(typeof letter.stand.town === 'string' && TOWN.test(letter.stand.town))) || !Array.isArray(letter.members)) return
    this.host = from
    this.heard = this.clock()
    this.stand = letter.stand
    this.members = letter.members.slice(0, SEATS).filter((one) => typeof one?.id === 'string' && known(one.who)).map(({ id, who, name }) => ({ id, who, name: plain(name) }))
  }

  beat() {
    const now = this.clock()
    if (!this.hosting) return this.wire.say({ kind: 'hello', who: this.who(), name: this.name(), edition: EDITION } satisfies Letter)
    for (const [id, { heard }] of this.guests) if (now - heard > AWAY) this.guests.delete(id)
    this.members = [{ id: this.wire.id, who: this.who(), name: this.name() }, ...[...this.guests].map(([id, { who, name }]) => ({ id, who, name }))]
    this.wire.say({ kind: 'stand', stand: this.stand, members: this.members, edition: EDITION } satisfies Letter)
  }

  want(town: string, part: number) {
    if (this.host) this.wire.say({ kind: 'want', town, part } satisfies Letter, this.host)
  }

  send(piece: Piece, to: string) {
    this.wire.say(piece satisfies Letter, to)
  }

  leave() {
    this.wire.say({ kind: 'bye' } satisfies Letter)
    this.wire.close()
  }
}

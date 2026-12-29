import { opened, sealed } from './post.ts'
import type { Wire } from './wire.ts'

export const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] }
const [OPENING, REST, CROWDED, TRIES] = [15000, 2000, 65536, 2]
const LOOSE = new Set(['here', 'all'])
const HOSTED = new Set(['party', 'lobby'])

export type Status = 'opening' | 'waiting' | 'in' | 'missing' | 'denied' | 'full' | 'closed' | 'offline'
const ENDS = new Set(['missing', 'denied', 'full', 'closed', 'taken'])

interface Link {
  line: RTCPeerConnection
  sure: RTCDataChannel
  quick: RTCDataChannel
  names: Set<string>
  early: RTCIceCandidateInit[]
  turn: Promise<unknown>
  timer: ReturnType<typeof setTimeout>
}

export interface Knock {
  id: string
  name: string
  pass: string
}

export interface Me {
  hosting: boolean
  pass: string
  name: string
  approved: (pass: string) => boolean
}

export class Net {
  status: Status = 'opening'
  knocks: Knock[] = []
  stuck = false
  readonly id = crypto.randomUUID()
  private socket: WebSocket | null = null
  private links = new Map<string, Link>()
  private peers = new Set<string>()
  private missed = new Map<string, number>()
  private host: string | null = null
  private ears = new Map<string, Set<{ id: string; tell: (letter: unknown, from: string) => void }>>()
  private gone = false
  private address: string
  private me: Me

  constructor(address: string, me: Me) {
    this.address = address
    this.me = me
    this.dial()
    addEventListener('pagehide', () => this.hang())
  }

  private dial() {
    if (this.gone) return
    const socket = (this.socket = new WebSocket(this.address))
    const { hosting, pass, name } = this.me
    socket.addEventListener('open', () => socket.send(JSON.stringify({ kind: hosting ? 'host' : 'join', id: this.id, pass, name })))
    socket.addEventListener('message', ({ data }) => {
      if (socket === this.socket) this.take(JSON.parse(data))
    })
    socket.addEventListener('close', () => {
      if (socket !== this.socket || this.gone || ENDS.has(this.status)) return
      if (this.status !== 'in') this.status = 'offline'
      setTimeout(() => this.dial(), REST)
    })
  }

  private say(letter: unknown) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(letter))
  }

  private take(letter: { kind: string; id: string; from: string; host: string | boolean | null; peers: string[]; name: string; pass: string; data: never }) {
    const { kind } = letter
    if (ENDS.has(kind)) this.status = kind === 'taken' ? 'closed' : (kind as Status)
    if (kind === 'waiting') this.status = 'waiting'
    if (kind === 'knock') this.knocked(letter)
    if (kind === 'in') {
      this.status = 'in'
      this.host = this.me.hosting ? this.id : (letter.host as string | null)
      for (const id of letter.peers) this.meet(id)
    }
    if (kind === 'peer') {
      if (letter.host) this.host = letter.id
      this.meet(letter.id)
    }
    if (kind === 'gone') {
      this.peers.delete(letter.id)
      this.missed.delete(letter.id)
    }
    if (kind === 'signal' && this.peers.has(letter.from)) this.signal(letter.from, letter.data)
  }

  private knocked({ id, name, pass }: Knock) {
    this.knocks = this.knocks.filter((one) => one.pass !== pass)
    if (this.me.approved(pass)) return this.say({ kind: 'admit', id })
    this.knocks.push({ id, name, pass })
  }

  answer(knock: Knock, yes: boolean) {
    this.knocks = this.knocks.filter((one) => one !== knock)
    this.say({ kind: yes ? 'admit' : 'deny', id: knock.id })
  }

  private meet(id: string) {
    this.peers.add(id)
    if (this.id < id && !this.links.has(id)) this.call(id)
  }

  private link(id: string) {
    const line = new RTCPeerConnection(ICE)
    const sure = line.createDataChannel('sure', { negotiated: true, id: 0 })
    const quick = line.createDataChannel('quick', { negotiated: true, id: 1, maxRetransmits: 0 })
    const link: Link = { line, sure, quick, names: new Set(), early: [], turn: Promise.resolve(), timer: setTimeout(() => this.drop(id, link), OPENING) }
    line.addEventListener('icecandidate', ({ candidate }) => candidate && this.signalTo(id, { ice: candidate.toJSON() }))
    line.addEventListener('connectionstatechange', () => line.connectionState === 'failed' && this.drop(id, link))
    sure.addEventListener('open', () => {
      clearTimeout(link.timer)
      this.missed.delete(id)
      this.stuck = false
    })
    for (const channel of [sure, quick]) {
      channel.binaryType = 'arraybuffer'
      channel.addEventListener('message', ({ data }) => this.receive(id, link, data))
      channel.addEventListener('close', () => this.drop(id, link))
    }
    this.links.set(id, link)
    return link
  }

  private signalTo(to: string, data: unknown) {
    this.say({ kind: 'signal', to, data })
  }

  private then(id: string, link: Link, run: () => Promise<unknown>) {
    link.turn = link.turn.then(run).catch(() => this.drop(id, link))
  }

  private call(id: string) {
    const link = this.link(id)
    this.then(id, link, async () => {
      await link.line.setLocalDescription()
      this.signalTo(id, { offer: link.line.localDescription!.sdp })
    })
  }

  private signal(id: string, { offer, answer, ice }: { offer?: string; answer?: string; ice?: RTCIceCandidateInit }) {
    if (offer) {
      const old = this.links.get(id)
      if (old) this.drop(id, old, false)
    }
    const link = offer ? this.link(id) : this.links.get(id)
    if (!link) return
    const { line, early } = link
    this.then(id, link, async () => {
      if (ice) return line.remoteDescription ? line.addIceCandidate(ice) : early.push(ice)
      await line.setRemoteDescription(offer ? { type: 'offer', sdp: offer } : { type: 'answer', sdp: answer })
      if (offer) {
        await line.setLocalDescription()
        this.signalTo(id, { answer: line.localDescription!.sdp })
      }
      for (const one of early.splice(0)) await line.addIceCandidate(one)
    })
  }

  private drop(id: string, link: Link, retry = true) {
    if (this.links.get(id) !== link) return
    this.links.delete(id)
    clearTimeout(link.timer)
    link.line.close()
    for (const name of link.names) {
      const [channel, from] = name.split('|')
      this.hand(channel, undefined, { kind: 'bye' }, from)
    }
    if (this.gone || !retry || !this.peers.has(id)) return
    const misses = (this.missed.get(id) ?? 0) + 1
    this.missed.set(id, misses)
    if (id === this.host || this.me.hosting) this.stuck = misses >= TRIES
    if (misses < TRIES * 2 && this.id < id) this.call(id)
  }

  private receive(id: string, link: Link, data: unknown) {
    const post = opened(data)
    if (!post || (HOSTED.has(post.channel) && !this.me.hosting && id !== this.host)) return
    const name = `${post.channel}|${post.from}`
    if (!link.names.has(name)) {
      if (link.names.size > 8 || post.from.includes('|') || [...this.links.values()].some(({ names }) => names.has(name))) return
      if ([...(this.ears.get(post.channel) ?? [])].some((ear) => ear.id === post.from)) return
      link.names.add(name)
    }
    this.hand(post.channel, post.to, post.letter, post.from)
  }

  private hand(channel: string, to: string | undefined, letter: unknown, from: string) {
    for (const ear of [...(this.ears.get(channel) ?? [])]) if (!to || to === ear.id) ear.tell(letter, from)
  }

  channel(channel: string, id: string = crypto.randomUUID()): Wire {
    const ear = { id, tell: (_letter: unknown, _from: string): void => undefined }
    if (!this.ears.has(channel)) this.ears.set(channel, new Set())
    this.ears.get(channel)!.add(ear)
    return {
      id,
      say: (letter, to) => {
        const loose = LOOSE.has((letter as { kind?: string }).kind ?? '')
        const known = to ? [...this.links.values()].filter(({ names }) => names.has(`${channel}|${to}`)) : [...this.links.values()]
        let parcel: Uint8Array<ArrayBuffer> | null = null
        for (const { sure, quick } of known) {
          const lane = loose ? quick : sure
          if (lane.readyState !== 'open' || (loose && lane.bufferedAmount > CROWDED)) continue
          lane.send((parcel ??= sealed({ channel, from: id, to, letter })))
        }
      },
      hear: (tell) => void (ear.tell = tell),
      close: () => void this.ears.get(channel)?.delete(ear),
    }
  }

  private hang() {
    this.gone = true
    for (const { line, timer } of this.links.values()) {
      clearTimeout(timer)
      line.close()
    }
    this.links.clear()
    this.socket?.close()
  }

  async leave() {
    if (this.me.hosting) this.say({ kind: 'close' })
    await new Promise((done) => setTimeout(done, 200))
    this.hang()
  }
}

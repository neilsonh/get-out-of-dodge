import { known } from './characters.ts'
import { ICE } from './net.ts'
import type { Wire } from './wire.ts'

const [HELLO, QUIET, MATES, LOUD, HOLD] = [1500, 6000, 3, 0.01, 700]

type Letter =
  | { kind: 'hello'; who: number }
  | { kind: 'offer' | 'answer'; sdp: string }
  | { kind: 'ice'; ice: RTCIceCandidateInit }
  | { kind: 'bye' }

interface Mate {
  line: RTCPeerConnection
  sound: HTMLAudioElement
  waiting: RTCIceCandidateInit[]
  sender: RTCRtpSender | null
  who: number
  heard: number
  spoke: number
  turn: Promise<unknown>
}

export type Mic = 'off' | 'on' | 'blocked'

export class Voice {
  mic: Mic = 'off'
  private wire: Wire
  private who: () => number
  private track: MediaStreamTrack | null = null
  private wanted = false
  private mates = new Map<string, Mate>()
  private said = -HELLO

  constructor(wire: Wire, who: () => number) {
    this.wire = wire
    this.who = who
    wire.hear((letter, from) => {
      if (typeof letter === 'object' && letter !== null) this.take(letter as Letter, from)
    })
    addEventListener('pointerdown', this.resume, { capture: true })
    addEventListener('keydown', this.resume, { capture: true })
  }

  private resume = () => {
    for (const { sound } of this.mates.values()) if (sound.paused && sound.srcObject) void sound.play().catch(() => undefined)
  }

  get talking() {
    const now = performance.now()
    return [...this.mates.values()].filter(({ spoke }) => now - spoke < HOLD).map(({ who }) => who)
  }

  get connected() {
    return [...this.mates.values()].filter(({ line }) => line.connectionState === 'connected').length
  }

  beat(now = performance.now()) {
    for (const mate of this.mates.values()) if (mate.line.getReceivers().some((from) => from.getSynchronizationSources().some(({ audioLevel }) => (audioLevel ?? 0) > LOUD))) mate.spoke = now
    for (const [id, { heard, line }] of this.mates) if (now - heard > QUIET || line.connectionState === 'failed') this.drop(id, true)
    if (now - this.said < HELLO) return
    this.said = now
    this.say({ kind: 'hello', who: this.who() })
  }

  async turn(on: boolean) {
    this.wanted = on
    if (!on) {
      this.track?.stop()
      this.track = null
      this.mic = 'off'
      return this.share()
    }
    if (this.track) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      const [track] = stream.getAudioTracks()
      if (!this.wanted || this.track) return track.stop()
      this.track = track
      this.mic = 'on'
      track.addEventListener('ended', () => {
        if (this.track === track) void this.turn(false)
      })
      this.share()
    } catch {
      if (this.wanted) this.mic = 'blocked'
    }
  }

  leave() {
    this.say({ kind: 'bye' })
    for (const id of [...this.mates.keys()]) this.drop(id)
    this.track?.stop()
    this.wire.close()
    removeEventListener('pointerdown', this.resume, { capture: true })
    removeEventListener('keydown', this.resume, { capture: true })
  }

  private say(letter: Letter, to?: string) {
    this.wire.say(letter, to)
  }

  private share() {
    for (const { sender } of this.mates.values()) void sender?.replaceTrack(this.track).catch(() => undefined)
  }

  private drop(id: string, tell = false) {
    const mate = this.mates.get(id)
    if (!mate) return
    this.mates.delete(id)
    mate.line.close()
    mate.sound.srcObject = null
    if (tell) this.say({ kind: 'bye' }, id)
  }

  private open(id: string): Mate | null {
    if (this.mates.size >= MATES) return null
    const mate: Mate = { line: new RTCPeerConnection(ICE), sound: new Audio(), waiting: [], sender: null, who: 0, heard: performance.now(), spoke: -HOLD, turn: Promise.resolve() }
    mate.line.addEventListener('icecandidate', ({ candidate }) => candidate && this.say({ kind: 'ice', ice: candidate.toJSON() }, id))
    mate.line.addEventListener('track', ({ track }) => {
      mate.sound.srcObject = new MediaStream([track])
      void mate.sound.play().catch(() => undefined)
    })
    this.mates.set(id, mate)
    return mate
  }

  private take(letter: Letter, from: string) {
    if (letter.kind === 'bye') return this.drop(from)
    if (letter.kind === 'offer') this.drop(from)
    let mate = this.mates.get(from) ?? null
    if (!mate && (letter.kind === 'offer' || (letter.kind === 'hello' && this.wire.id < from))) {
      mate = this.open(from)
      if (mate && letter.kind === 'hello') this.call(mate, from)
    }
    if (!mate) return
    mate.heard = performance.now()
    if (letter.kind === 'hello') mate.who = known(letter.who) ? letter.who : 0
    else this.next(mate, from, () => this.settle(mate, letter, from))
  }

  private next(mate: Mate, id: string, run: () => Promise<unknown>) {
    mate.turn = mate.turn.then(run).catch(() => {
      if (this.mates.get(id) === mate) this.drop(id, true)
    })
  }

  private call(mate: Mate, to: string) {
    mate.sender = mate.line.addTransceiver('audio', { direction: 'sendrecv' }).sender
    this.next(mate, to, async () => {
      await mate.sender!.replaceTrack(this.track)
      await mate.line.setLocalDescription()
      this.say({ kind: 'offer', sdp: mate.line.localDescription!.sdp }, to)
    })
  }

  private async settle({ line, waiting }: Mate, letter: Letter, from: string) {
    if (letter.kind === 'ice') {
      if (line.remoteDescription) await line.addIceCandidate(letter.ice)
      else waiting.push(letter.ice)
      return
    }
    if (letter.kind !== 'offer' && letter.kind !== 'answer') return
    await line.setRemoteDescription({ type: letter.kind, sdp: letter.sdp })
    if (letter.kind === 'offer') {
      const [audio] = line.getTransceivers()
      audio.direction = 'sendrecv'
      const now = this.mates.get(from)
      if (now) now.sender = audio.sender
      await audio.sender.replaceTrack(this.track)
      await line.setLocalDescription()
      this.say({ kind: 'answer', sdp: line.localDescription!.sdp }, from)
    }
    for (const ice of waiting.splice(0)) await line.addIceCandidate(ice)
  }
}

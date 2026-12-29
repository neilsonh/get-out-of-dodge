import { each, load, pick } from './clips'
import type { Harm } from './harm'
import { SHOTS, type Gun, type Voice } from './goods'
import type { Beat } from './reload'
import { settings } from './settings'
import type { Surface } from './surface'

let context: AudioContext | null = null
let hiss: AudioBuffer | null = null
let master: AudioNode | null = null
let output: GainNode | null = null
let street: AudioNode | null = null
let drone: GainNode | null = null
let motor: { voices: { gain: GainNode; source: AudioBufferSourceNode; at: number }[]; out: GainNode; tone: BiquadFilterNode } | { wave: OscillatorNode; soft: BiquadFilterNode } | null = null
let dull: BiquadFilterNode | null = null
let room: GainNode | null = null
let air: { rumble: GainNode; wind: GainNode; gust: BiquadFilterNode; next: number } | null = null

let tires: { gain: GainNode; tone: BiquadFilterNode; voices: OscillatorNode[] } | null = null
const wails = new Map<number, { source: AudioBufferSourceNode; gain: GainNode; place: PannerNode }>()

interface Spot {
  x: number
  y: number
  z: number
}

let stale = false
let heard = { at: 0, time: 0 }

function renew() {
  const old = context
  context = hiss = master = output = street = drone = motor = dull = room = air = tires = null
  blade = null
  wails.clear()
  stale = false
  heard = { at: performance.now(), time: 0 }
  ready()
  void old?.close().catch(() => undefined)
}

function wake() {
  if (!context || stale) return renew()
  const now = performance.now()
  if (now - heard.at > 1000) {
    if (context.state === 'running' && context.currentTime === heard.time) return renew()
    heard = { at: now, time: context.currentTime }
  }
  if (context.state !== 'running') void context.resume().catch(() => undefined)
}

export function listen() {
  void load()
  for (const kind of ['pointerdown', 'keydown'] as const) addEventListener(kind, wake, { capture: true })
  navigator.mediaDevices?.addEventListener('devicechange', () => (stale = true))
}

function ready() {
  context ??= new AudioContext()
  if (!hiss) {
    hiss = context.createBuffer(1, context.sampleRate, context.sampleRate)
    const data = hiss.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const squeeze = new DynamicsCompressorNode(context, { threshold: -14, ratio: 7, attack: 0.002, release: 0.18 })
    const curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * 4) * 0.96)
    new PannerNode(context, { panningModel: 'HRTF' }).connect(context.destination)
    squeeze.connect(new GainNode(context, { gain: 0.32 })).connect(new WaveShaperNode(context, { curve })).connect((dull = new BiquadFilterNode(context, { type: 'lowpass', frequency: 20000, Q: 0.3 }))).connect((output = new GainNode(context, { gain: settings.sound }))).connect(context.destination)
    master = squeeze
    const long = Math.floor(context.sampleRate * 1.7)
    const echo = context.createBuffer(2, long, context.sampleRate)
    for (const side of [0, 1]) {
      const wave = echo.getChannelData(side)
      let last = 0
      for (let i = 0; i < long; i++) {
        const t = i / long
        const slap = [0.05, 0.11, 0.19].some((at) => Math.abs(t * 1.7 - at - side * 0.012) < 0.004) ? 3 : 1
        last += (Math.random() * 2 - 1 - last) * (0.5 - t * 0.38)
        wave[i] = last * (1 - t) ** 4 * slap
      }
    }
    const hall = new ConvolverNode(context, { buffer: echo })
    room = new GainNode(context, { gain: 0.55 })
    hall.connect(room).connect(squeeze)
    street = hall
  }
  if (context.state !== 'running') void context.resume().catch(() => undefined)
  return context
}

function burst(loud: number, long: number, tone: number, { type = 'lowpass' as BiquadFilterType, after = 0, echo = 0, sweep = tone } = {}) {
  const audio = ready()
  const at = audio.currentTime + after
  const source = new AudioBufferSourceNode(audio, { buffer: hiss })
  const filter = new BiquadFilterNode(audio, { type, frequency: tone, Q: type === 'bandpass' ? 1.2 : 0.7 })
  filter.frequency.setValueAtTime(tone, at)
  filter.frequency.exponentialRampToValueAtTime(sweep, at + long)
  const gain = new GainNode(audio, { gain: 0 })
  gain.gain.setValueAtTime(loud, at)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + long)
  source.connect(filter).connect(gain).connect(master!)
  if (echo) gain.connect(new GainNode(audio, { gain: echo })).connect(street!)
  source.start(at, Math.random() * 0.5, long)
}

function note(from: number, to: number, long: number, loud: number, type: OscillatorType = 'sine', after = 0) {
  const audio = ready()
  const at = audio.currentTime + after
  const wave = new OscillatorNode(audio, { type, frequency: from })
  const gain = new GainNode(audio, { gain: 0 })
  gain.gain.setValueAtTime(loud, at)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + long)
  wave.frequency.setValueAtTime(from, at)
  wave.frequency.exponentialRampToValueAtTime(to, at + long)
  wave.connect(gain).connect(master!)
  wave.start(at)
  wave.stop(at + long)
}

function clip(name: string, { loud = 1, rate = 1, at = null as Spot | null, echo = 0, after = 0, long = 0, tone = 0, near = 2 } = {}) {
  const chosen = pick(name)
  if (!chosen) return false
  const audio = ready()
  const when = audio.currentTime + after
  const source = new AudioBufferSourceNode(audio, { buffer: chosen.buffer, playbackRate: rate })
  const gain = new GainNode(audio, { gain: loud })
  let last: AudioNode = source
  if (tone) last = last.connect(new BiquadFilterNode(audio, { type: 'lowpass', frequency: tone }))
  last = last.connect(gain)
  if (at) last = last.connect(new PannerNode(audio, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: near, rolloffFactor: 1.3, positionX: at.x, positionY: at.y, positionZ: at.z }))
  last.connect(master!)
  if (echo) last.connect(new GainNode(audio, { gain: echo })).connect(street!)
  source.start(when, chosen.from)
  if (long) {
    gain.gain.setValueAtTime(loud, when + long * 0.6)
    gain.gain.linearRampToValueAtTime(0, when + long)
    source.stop(when + long + 0.01)
  }
  return true
}

function muffle(tone: number, long: number) {
  const audio = ready()
  const { frequency } = dull!
  frequency.cancelScheduledValues(audio.currentTime)
  frequency.setValueAtTime(tone, audio.currentTime)
  frequency.exponentialRampToValueAtTime(20000, audio.currentTime + long)
}

function knock(loud: number, long: number, tone: number, sweep: number, at: Spot, after = 0, type: BiquadFilterType = 'lowpass') {
  const audio = ready()
  const when = audio.currentTime + after
  const source = new AudioBufferSourceNode(audio, { buffer: hiss })
  const filter = new BiquadFilterNode(audio, { type, frequency: tone })
  filter.frequency.setValueAtTime(tone, when)
  filter.frequency.exponentialRampToValueAtTime(sweep, when + long)
  const gain = new GainNode(audio, { gain: 0 })
  gain.gain.setValueAtTime(loud, when)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + long)
  source.connect(filter).connect(gain).connect(new PannerNode(audio, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 2, rolloffFactor: 1.3, positionX: at.x, positionY: at.y, positionZ: at.z })).connect(master!)
  source.start(when, Math.random() * 0.5, long)
}

function rubber(audio: AudioContext, out: AudioNode) {
  const tone = new BiquadFilterNode(audio, { type: 'bandpass', frequency: 1200, Q: 1.6 })
  const grit = new AudioBufferSourceNode(audio, { buffer: hiss, loop: true })
  const shake = new GainNode(audio, { gain: 260 })
  const voices = [640, 815, 1010].map((frequency) => new OscillatorNode(audio, { type: 'sawtooth', frequency }))
  grit.connect(new GainNode(audio, { gain: 0.5 })).connect(tone)
  grit.connect(new BiquadFilterNode(audio, { type: 'lowpass', frequency: 90 })).connect(shake)
  for (const voice of voices) {
    shake.connect(voice.frequency)
    voice.connect(new GainNode(audio, { gain: 0.22 })).connect(tone)
    voice.start()
  }
  grit.start()
  voices[0].onended = () => grit.stop()
  tone.connect(out)
  return { tone, voices }
}

function ground(on: Surface, loud: number, at: Spot | null = null) {
  const brush = (share: number, long: number, tone: number, sweep: number, after: number, type: BiquadFilterType) => (at ? knock(loud * share, long, tone * vary(0.15), sweep, at, after, type) : burst(loud * share, long, tone * vary(0.15), { type, sweep, after }))
  if (on === 'grass') {
    brush(0.5, 0.13, 2300, 1100, 0, 'bandpass')
    brush(0.35, 0.1, 3400, 1900, 0.05, 'bandpass')
    brush(0.6, 0.07, 260, 110, 0, 'lowpass')
    return
  }
  brush(0.7, 0.06, 420, 140, 0, 'lowpass')
  for (let i = 0; i < 4; i++) brush(0.28 + Math.random() * 0.3, 0.025, 1500 + Math.random() * 1900, 1200, 0.008 + i * 0.022 * vary(0.4), 'bandpass')
}

const vary = (much: number) => 1 - much + Math.random() * much * 2

const click = (after: number, tone = 2600, loud = 0.35) => (burst(loud, 0.035, tone, { type: 'bandpass', after }), burst(loud * 0.6, 0.02, tone * 1.9, { type: 'bandpass', after: after + 0.012 }))

const VOICE: Record<Voice, { crack: number; body: number; tone: number; deep: number; long: number; echo: number; low: number }> = {
  pistol: { crack: 0.5, body: 0.5, tone: 2500, deep: 0.4, long: 0.1, echo: 0.4, low: 190 },
  heavy: { crack: 0.5, body: 0.75, tone: 1700, deep: 0.7, long: 0.14, echo: 0.5, low: 150 },
  magnum: { crack: 0.9, body: 1, tone: 1800, deep: 0.95, long: 0.28, echo: 1.1, low: 140 },
  shotgun: { crack: 0.6, body: 1.2, tone: 1150, deep: 1.1, long: 0.34, echo: 1, low: 120 },
  rifle: { crack: 0.85, body: 0.85, tone: 1800, deep: 0.8, long: 0.2, echo: 0.7, low: 160 },
  sharp: { crack: 0.85, body: 0.6, tone: 2700, deep: 0.5, long: 0.12, echo: 0.45, low: 185 },
  cannon: { crack: 1.2, body: 1.4, tone: 1300, deep: 1.4, long: 0.55, echo: 2, low: 110 },
  thump: { crack: 0.1, body: 0.7, tone: 620, deep: 1.2, long: 0.2, echo: 0.5, low: 170 },
  heat: { crack: 0.6, body: 0.8, tone: 1400, deep: 0.8, long: 0.3, echo: 0.8, low: 150 },
  rocket: { crack: 0.7, body: 1.2, tone: 1500, deep: 1, long: 0.7, echo: 1.6, low: 120 },
}
const RECORDED: Partial<Record<Gun, [clip: string, rate: number]>> = {
  m1911: ['m1911', 1], p38: ['ppq', 0.93], glock: ['ppq', 1], beretta: ['bersa', 0.97], luger: ['ppq', 1.07], colt: ['revolver', 0.84], python: ['revolver', 0.9], eagle: ['revolver', 0.76],
  uzi: ['smg', 0.94], mac10: ['smg', 1.04], sten: ['smg', 0.9], mp40: ['smg', 1], thompson: ['m1911', 0.93], mp5: ['smg', 1.12], ppsh: ['ppsh', 1], p90: ['smg', 1.22],
  coach: ['nova', 0.9], trench: ['model12', 1], spas12: ['mossberg', 0.86], aa12: ['mossberg', 1],
  kar98: ['mosin', 1], winchester: ['lever', 1], garand: ['springfield', 1], fal: ['tikka', 0.86], stg44: ['sks', 1.06], ak47: ['ak47', 1], m4: ['ar15', 1], m16: ['ar15', 0.92], famas: ['ar15', 1.1], aug: ['savage', 1],
  remington: ['tikka', 1], dragunov: ['mosin', 1.1], barrett: ['springfield', 0.7],
  bar1918: ['springfield', 0.94], rpk: ['ak47', 0.88], mg42: ['arisaka', 1.08], m60: ['sks', 0.88],
}
const PITCH = new Map<Gun, number>([['stg44', 1.2], ['ak47', 0.98], ['bar1918', 0.8], ['m60', 0.66], ['mg42', 1.32]])

const TWANG: Partial<Record<Gun, () => void>> = {
  bow: () => (note(150 * vary(0.05), 88, 0.16, 0.5, 'triangle'), burst(0.35, 0.05, 1900, { type: 'bandpass', sweep: 700 }), burst(0.16, 0.26, 2600, { type: 'bandpass', sweep: 900, after: 0.02 })),
  crossbow: () => (click(0, 820, 0.9), note(128 * vary(0.05), 58, 0.2, 1, 'triangle'), note(330 * vary(0.05), 240, 0.16, 0.22, 'triangle', 0.012), burst(0.8, 0.05, 900, { sweep: 220 }), burst(0.18, 0.05, 420, { type: 'bandpass', after: 0.05 }), burst(0.14, 0.24, 2600, { type: 'bandpass', sweep: 1000, after: 0.02 })),
  heater: () => {
    const pitch = vary(0.05)
    click(0, 1900 * pitch, 0.8)
    note(92 * pitch, 47, 0.26, 1.5, 'sine')
    note(1240 * pitch, 170, 0.24, 0.3, 'sawtooth', 0.006)
    note(1870 * pitch, 240, 0.17, 0.2, 'triangle', 0.006)
    burst(1.1, 0.2, 3400 * pitch, { type: 'bandpass', sweep: 420, echo: 0.9 })
    burst(0.22, 0.5, 6200, { type: 'highpass', after: 0.06, echo: 0.3 })
    for (const after of [0.16, 0.25, 0.37]) click(after, 3100 * vary(0.12), 0.12)
  },
  nailgun: () => (burst(1.3, 0.045, 2600 * vary(0.08), { sweep: 500, echo: 0.2 }), note(170 * vary(0.06), 60, 0.05, 0.9), click(0.012, 2300, 0.7), burst(0.28, 0.06, 5200, { type: 'highpass', after: 0.03 })),
}

let blade: { waves: OscillatorNode[]; out: GainNode; tone: BiquadFilterNode; grit: AudioBufferSourceNode } | null = null

function spanning(beat: Beat) {
  if (beat === 'open') (click(0, 1500, 0.5), click(0.05, 900, 0.35))
  if (beat === 'open' || beat === 'lift') [0, 0.07, 0.15, 0.22, 0.3].forEach((after, i) => (burst(0.13, 0.08, 330 + i * 60, { type: 'bandpass', after }), note(74 + i * 5, 68 + i * 5, 0.06, 0.12, 'sawtooth', after)))
  if (beat === 'catch') (click(0, 1050, 1), note(190, 88, 0.09, 0.5, 'triangle'), click(0.03, 2100, 0.4))
  if (beat === 'fresh') burst(0.09, 0.1, 900, { type: 'bandpass', sweep: 1500 })
  if (beat === 'in') (click(0, 620, 0.55), note(260, 170, 0.05, 0.3, 'triangle'), burst(0.1, 0.12, 1500, { type: 'bandpass', sweep: 700 }))
}

function thud(kick: number) {
  const loud = 0.8 + Math.min(0.5, kick * 9)
  burst(1.15 * loud, 0.075, 1500 * vary(0.08), { sweep: 260, echo: 0.12 })
  burst(0.3 * loud, 0.13, 4200 * vary(0.08), { type: 'highpass' })
  note(165 * vary(0.05), 62, 0.075, 0.55 * loud)
  click(0.024, 2500 * vary(0.05), 0.4)
}

export const sounds = {
  shot: (gun: Gun, quiet = false) => {
    if (TWANG[gun]) return TWANG[gun]()
    if (quiet) return thud(SHOTS[gun].kick)
    const { voice, wait, auto, kick } = SHOTS[gun]
    const { crack, body, tone, deep, long, echo, low } = VOICE[voice]
    if (!PITCH.has(gun)) PITCH.set(gun, 0.85 + ((gun.length * 37 + gun.charCodeAt(0) * 11 + gun.charCodeAt(1) * 5) % 30) / 100)
    const vary = PITCH.get(gun)! * (0.95 + Math.random() * 0.1)
    const punch = 1.5 + Math.min(0.9, kick * 14)
    const tail = (auto ? Math.min(long, wait * 2.4) : long) * (0.8 + Math.min(0.9, kick * 16))
    const [name, rate] = RECORDED[gun] ?? []
    if (name && clip(`gun-${name}`, { loud: 3 + kick * 20, rate: rate! * (0.98 + Math.random() * 0.04), echo: 0.3 + echo * 0.6, long: auto ? 0.6 : 0 })) return note(low, 38, tail * 0.6, deep * punch * 0.45)
    burst(crack * punch, 0.022, 5200 * vary, { type: 'highpass' })
    burst(body * punch, tail, (tone * 2.7 * vary) / (0.85 + kick * 9), { sweep: tone * 0.28, echo })
    note(low * vary, 38, tail * 0.75, deep * punch * (0.7 + Math.min(0.6, kick * 12)))
    if (voice === 'rocket') burst(0.9, 1.1, 900, { type: 'bandpass', sweep: 260, after: 0.03, echo: 0.8 })
    else click(0.03, 3400, 0.08)
  },
  bang: (gun: Gun, quiet: boolean, at: Spot) => {
    const { kick } = SHOTS[gun]
    const loud = quiet ? 0.5 : 3 + kick * 20
    const [name, rate] = RECORDED[gun] ?? []
    if (!quiet && name && clip(`gun-${name}`, { loud, rate: rate! * vary(0.02), echo: 0.4, at, near: 8 })) return
    knock(loud * 2, 0.16, quiet ? 1500 : 3600, 180, at)
    if (!quiet) knock(loud, 0.03, 5200, 5000, at, 0, 'highpass')
  },
  volume: (level: number) => output?.gain.setTargetAtTime(level, output.context.currentTime, 0.02),
  hit: () => clip('punch', { loud: 0.8, rate: 1.15 * vary(0.06) }) ? note(210, 85, 0.06, 0.2) : (burst(1.5, 0.08, 1700, { sweep: 380 }), note(190, 70, 0.09, 0.8)),
  head: () => (burst(0.6, 0.06, 3200, { sweep: 700 }), note(1250, 760, 0.07, 0.2, 'triangle'), note(180, 60, 0.09, 0.4)),
  down: () => (burst(0.5, 0.16, 520, { after: 0.2, sweep: 140 }), note(120, 42, 0.18, 0.5, 'sine', 0.2)),
  step: (loud: number, running = false, on: Surface = 'hard') => {
    if (on !== 'hard') {
      ground(on, 1.2 * loud)
      if (running) note(80 * vary(0.08), 44, 0.07, 0.24 * loud)
      return
    }
    if (!clip('step', { loud: 0.5 * loud, rate: vary(0.06) * (running ? 0.94 : 1) })) burst(1.6 * loud, 0.09, 700 + Math.random() * 300, { sweep: 200 })
    if (!running) return
    note(88 * vary(0.08), 46, 0.07, 0.3 * loud)
    burst(0.14, 0.13, 1700 * vary(0.2), { type: 'bandpass', sweep: 800, after: 0.05 })
  },
  tread: (at: Spot, loud: number, on: Surface = 'hard') => {
    if (on !== 'hard') return ground(on, 3.4 * loud, at)
    if (!clip('step', { loud: 1.1 * loud, rate: 0.86 * vary(0.07), at, echo: 0.12 })) knock(3 * loud, 0.09, 520 * vary(0.2), 160, at)
    knock(0.5 * loud, 0.05, 3600 * vary(0.2), 2600, at, 0.04)
  },
  shout: (kind: 'charge' | 'effort' | 'pain' | 'down' | 'scream', at: Spot, rate = 1) => void clip(kind, { loud: { charge: 1, effort: 0.5, pain: 0.65, down: 0.8, scream: 1.1 }[kind], rate: rate * vary(0.03), at, echo: 0.2, near: 3 }),
  approach: (from: Spot, to: Spot, loud: number) => {
    const chosen = pick('siren')
    if (!chosen) return false
    const audio = ready()
    const { buffer } = chosen
    const now = audio.currentTime
    const long = Math.max(8, buffer.duration)
    const source = new AudioBufferSourceNode(audio, { buffer, loop: true, loopStart: 0.1, loopEnd: buffer.duration - 0.1 })
    const tone = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 700 })
    const gain = new GainNode(audio, { gain: 0 })
    const place = new PannerNode(audio, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 14, rolloffFactor: 1, positionX: from.x, positionY: from.y, positionZ: from.z })
    gain.gain.linearRampToValueAtTime(loud, now + 1.5)
    gain.gain.setValueAtTime(loud, now + long - 2.5)
    gain.gain.linearRampToValueAtTime(0, now + long)
    tone.frequency.setValueAtTime(700, now)
    tone.frequency.linearRampToValueAtTime(3200, now + long * 0.8)
    for (const axis of ['X', 'Y', 'Z'] as const) {
      const param = place[`position${axis}`]
      const key = axis.toLowerCase() as 'x' | 'y' | 'z'
      param.setValueAtTime(from[key], now)
      param.linearRampToValueAtTime(to[key], now + long)
    }
    source.connect(tone).connect(gain).connect(place).connect(master!)
    gain.connect(new GainNode(audio, { gain: 0.12 })).connect(street!)
    source.start(now)
    source.stop(now + long)
    return true
  },
  screech: (at: Spot) => {
    const audio = ready()
    const now = audio.currentTime
    const place = new PannerNode(audio, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 6, rolloffFactor: 1.1, positionX: at.x, positionY: at.y, positionZ: at.z })
    const gain = new GainNode(audio, { gain: 0 })
    gain.gain.linearRampToValueAtTime(1.3, now + 0.06)
    gain.gain.setValueAtTime(1.3, now + 0.8)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5)
    const { tone, voices } = rubber(audio, gain)
    tone.frequency.setValueAtTime(1500, now)
    tone.frequency.linearRampToValueAtTime(980, now + 1.4)
    voices.forEach((voice, i) => {
      voice.frequency.linearRampToValueAtTime(voice.frequency.value * (0.72 + i * 0.03), now + 1.4)
      voice.stop(now + 1.6)
    })
    gain.connect(place).connect(master!)
    gain.connect(new GainNode(audio, { gain: 0.15 })).connect(street!)
    knock(2.4, 0.12, 500, 120, at, 1.35)
  },
  skid: (level: number, on: Surface = 'hard') => {
    if (!tires && level < 0.05) return
    const audio = ready()
    if (!tires) {
      const gain = new GainNode(audio, { gain: 0 })
      gain.connect(master!)
      tires = { gain, ...rubber(audio, gain) }
    }
    const now = audio.currentTime
    const rough = on !== 'hard'
    tires.gain.gain.setTargetAtTime(level < 0.05 ? 0 : 0.1 + level * 0.32, now, level < 0.05 ? 0.09 : 0.04)
    tires.tone.frequency.setTargetAtTime(rough ? 420 : 1000 + level * 700, now, 0.05)
    tires.voices.forEach((voice, i) => voice.frequency.setTargetAtTime(rough ? 40 : [640, 815, 1010][i] * (0.86 + level * 0.24), now, 0.05))
  },
  wails: (cars: (Spot & { id: number })[]) => {
    if (!context || (!cars.length && !wails.size)) return
    const audio = ready()
    const now = audio.currentTime
    for (const { id, x, y, z } of cars) {
      let wail = wails.get(id)
      if (!wail) {
        const chosen = pick('siren')
        if (!chosen) return
        const source = new AudioBufferSourceNode(audio, { buffer: chosen.buffer, loop: true, loopStart: 0.1, loopEnd: chosen.buffer.duration - 0.1 })
        const gain = new GainNode(audio, { gain: 0 })
        const place = new PannerNode(audio, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 12, rolloffFactor: 1.2, positionX: x, positionY: y, positionZ: z })
        source.connect(gain).connect(place).connect(master!)
        gain.connect(new GainNode(audio, { gain: 0.05 })).connect(street!)
        source.start(now, Math.random())
        gain.gain.setTargetAtTime(0.6, now, 0.5)
        wail = { source, gain, place }
        wails.set(id, wail)
      }
      wail.place.positionX.setTargetAtTime(x, now, 0.03)
      wail.place.positionY.setTargetAtTime(y, now, 0.03)
      wail.place.positionZ.setTargetAtTime(z, now, 0.03)
    }
    for (const [id, { source, gain }] of wails) {
      if (cars.some((car) => car.id === id)) continue
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(0, now, 0.18)
      source.stop(now + 1.2)
      wails.delete(id)
    }
  },
  flop: (at: Spot, loud: number) => (knock(11 * loud, 0.13, 420, 70, at), knock(2.5 * loud, 0.05, 1500, 500, at, 0.01)),
  door: (at: Spot) => (knock(6, 0.09, 700, 180, at), knock(2, 0.03, 2600, 1500, at, 0.02)),
  smash: (loud: number) => {
    burst(1.8 * loud, 0.22, 1500, { sweep: 160, echo: 0.3 })
    note(95, 34, 0.24, 1.4 * loud)
    for (let i = 0; i < 5; i++) burst(0.3 * loud, 0.05, 2600 + Math.random() * 2600, { type: 'bandpass', after: 0.03 + Math.random() * 0.22 })
    clip('metal', { loud: 0.9 * loud, rate: 0.7 * vary(0.1) })
  },
  windup: (at: Spot) => knock(1.4, 0.2, 600, 2100, at, 0.05, 'bandpass'),
  field: (at: Spot, ahead: Spot, open: number) => {
    if (!context || !room) return
    const { listener, currentTime } = context
    const set = (param: AudioParam, value: number) => param.setTargetAtTime(value, currentTime, 0.02)
    if (listener.positionX) {
      set(listener.positionX, at.x)
      set(listener.positionY, at.y)
      set(listener.positionZ, at.z)
      set(listener.forwardX, ahead.x)
      set(listener.forwardY, ahead.y)
      set(listener.forwardZ, ahead.z)
    } else {
      listener.setPosition(at.x, at.y, at.z)
      listener.setOrientation(ahead.x, ahead.y, ahead.z, 0, 1, 0)
    }
    room.gain.setTargetAtTime(0.25 + (1 - open) * 0.6, currentTime, 0.4)
  },
  air: (night: boolean, speed: number, quiet: boolean) => {
    if (!context || context.state !== 'running') return
    const audio = ready()
    if (!air) {
      const bed = (type: BiquadFilterType, frequency: number) => {
        const source = new AudioBufferSourceNode(audio, { buffer: hiss, loop: true })
        const tone = new BiquadFilterNode(audio, { type, frequency })
        const gain = new GainNode(audio, { gain: 0 })
        source.connect(tone).connect(gain).connect(master!)
        source.start()
        return { tone, gain }
      }
      const [low, high] = [bed('lowpass', 150), bed('bandpass', 420)]
      air = { rumble: low.gain, wind: high.gain, gust: high.tone, next: audio.currentTime + 1 }
    }
    const now = audio.currentTime
    air.rumble.gain.setTargetAtTime(quiet ? 0 : night ? 0.05 : 0.09, now, 0.5)
    air.wind.gain.setTargetAtTime(quiet ? 0 : 0.012 + 0.01 * Math.sin(now * 0.4) + Math.min(0.2, (speed / 23) ** 2 * 0.2), now, 0.2)
    air.gust.frequency.setTargetAtTime(380 + 120 * Math.sin(now * 0.27) + speed * 32, now, 0.3)
    if (quiet || now < air.next) return
    const loud = 0.4 + Math.random() * 0.6
    if (night) {
      const pitch = 4100 + Math.random() * 500
      for (let i = 0; i < 3; i++) note(pitch, pitch * 0.985, 0.045, 0.016 * loud, 'sine', i * 0.055)
      air.next = now + 0.35 + Math.random() * 0.7
    } else {
      const pitch = 2600 + Math.random() * 1700
      const count = 2 + Math.floor(Math.random() * 4)
      for (let i = 0; i < count; i++) note(pitch * vary(0.1), pitch * vary(0.2), 0.09, 0.014 * loud, 'sine', i * (0.12 + Math.random() * 0.05))
      air.next = now + 3 + Math.random() * 9
    }
  },
  land: () => clip('step', { loud: 1, rate: 0.75 }) ? note(95, 45, 0.09, 0.25) : (burst(0.28, 0.1, 520, { sweep: 130 }), note(95, 45, 0.09, 0.22)),
  swap: () => (click(0, 1500, 0.22), click(0.09, 2300, 0.28)),
  open: () => (burst(0.2, 0.1, 900, { type: 'bandpass', sweep: 380 }), note(880, 870, 0.3, 0.07, 'triangle', 0.06), note(1175, 1165, 0.35, 0.06, 'triangle', 0.16)),
  close: () => burst(0.2, 0.1, 420, { type: 'bandpass', sweep: 220 }),
  move: () => click(0, 2900, 0.09),
  over: () => [196, 165, 131, 98].forEach((tone, i) => note(tone, tone * 0.97, 0.9, 0.24, 'triangle', i * 0.32)),
  blast: () => (burst(3.4, 1.3, 1800, { sweep: 90, echo: 2.4 }), note(95, 24, 1.1, 3.2), burst(0.5, 0.05, 4000, { type: 'highpass' })),
  scald: () => (burst(1.9, 0.5, 2300, { sweep: 130, echo: 1.3 }), note(130, 34, 0.45, 1.9), burst(0.5, 0.9, 5200, { type: 'highpass', after: 0.05 }), note(620, 90, 0.3, 0.24, 'sawtooth')),
  jet: () => (burst(0.5, 1.1, 300, { type: 'bandpass', sweep: 1500 }), burst(2.2, 2.6, 1600, { sweep: 160, after: 0.9, echo: 1.4 })),
  nuke: () => (burst(4, 5, 900, { sweep: 50, echo: 3 }), note(60, 20, 4.5, 3.6), burst(1.6, 3.5, 300, { sweep: 60, after: 1.4 })),
  flash: () => (burst(1.3, 0.12, 6000, { echo: 1.6 }), note(3100, 3000, 1.6, 0.05)),
  ping: () => (note(4150, 4080, 0.55, 0.16, 'sine', 0.05), note(6230, 6150, 0.4, 0.09, 'sine', 0.05), click(0.04, 3800, 0.3)),
  rack: (style: 'bolt' | 'pump' | 'lever') => (style !== 'bolt' ? (click(0, 1500, 0.6), click(0.17, 1900, 0.6)) : (click(0, 2600, 0.4), click(0.1, 1800, 0.4), click(0.3, 2300, 0.45))),
  tick: () => note(740, 700, 0.05, 0.12, 'triangle'),
  pickup: () => [523, 659, 784, 1047].forEach((tone, i) => note(tone, tone, 0.3, 0.14, 'triangle', i * 0.08)),
  rise: () => note(90, 520, 0.9, 0.2, 'triangle'),
  swing: () => burst(0.22, 0.16, 700, { type: 'bandpass', sweep: 1900 }),
  thud: () => clip('punch', { loud: 1.1, rate: 0.9 * vary(0.06) }) ? note(110, 45, 0.12, 0.4) : (burst(1.1, 0.12, 800, { sweep: 180 }), note(110, 42, 0.14, 0.8)),
  hurt: (harm: Harm) => {
    if (harm !== 'baton') return note(160, 70, 0.2, 0.35, 'triangle')
    if (!clip('punch', { loud: 1.7, rate: 0.82 * vary(0.05) })) burst(2.6, 0.13, 1100, { sweep: 160 })
    clip('wood', { loud: 0.7, rate: 0.8 * vary(0.06) })
    burst(1.6, 0.03, 2400, { type: 'bandpass', sweep: 1100 })
    note(130, 38, 0.24, 2)
    note(2900, 2860, 0.7, 0.022, 'sine', 0.04)
    muffle(750, 0.45)
  },
  creak: () => [0, 0.09, 0.2, 0.33, 0.48].forEach((after, i) => burst(0.07, 0.07, 500 + i * 90, { type: 'bandpass', after })),
  lodge: (at: Spot, kind: 'bow' | 'crossbow' | 'nailgun') => (knock(kind === 'nailgun' ? 2.6 : 6, 0.06, 900, 220, at), knock(kind === 'nailgun' ? 2 : 2.4, 0.03, 2800, 1700, at, 0.004, 'bandpass')),
  heave: (melee: 'sword' | 'golf' | 'guitar') => {
    if (melee === 'sword') burst(0.4, 0.2, 1500, { type: 'bandpass', sweep: 4200, after: 0.1 })
    else burst(0.45, 0.26, 380, { type: 'bandpass', sweep: melee === 'golf' ? 2600 : 1300, after: melee === 'golf' ? 0.36 : 0.3 })
  },
  heavy: (melee: 'sword' | 'golf' | 'guitar') => {
    if (melee === 'sword') return void (burst(0.9, 0.09, 2600, { sweep: 500 }), note(170, 60, 0.1, 0.7), note(3300, 3240, 0.24, 0.05))
    note(110, 38, 0.2, 1.4)
    if (melee === 'golf') return void (click(0, 3600, 1.1), note(2450, 2400, 0.3, 0.14), burst(1.2, 0.1, 1200, { sweep: 200 }))
    burst(1.6, 0.16, 1700, { sweep: 240, echo: 0.3 })
    for (const [i, tone] of [82, 110, 147, 196, 247, 330].entries()) note(tone * vary(0.03), tone * 0.96, 1.3 - i * 0.12, 0.16, 'triangle', i * 0.006)
  },
  saw: (level: number | null) => {
    if (level === null && !blade) return
    const audio = ready()
    const now = audio.currentTime
    if (level === null) {
      const { waves, out, grit } = blade!
      out.gain.setTargetAtTime(0, now, 0.06)
      for (const node of [...waves, grit]) node.stop(now + 0.4)
      blade = null
      return
    }
    if (!blade) {
      const tone = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 900 })
      const out = new GainNode(audio, { gain: 0 })
      const chop = new GainNode(audio, { gain: 0.6 })
      const waves = [1, 1.98, 0.5].map((ratio, i) => new OscillatorNode(audio, { type: i === 2 ? 'square' : 'sawtooth', frequency: 46 * ratio }))
      const grit = new AudioBufferSourceNode(audio, { buffer: hiss, loop: true })
      waves[0].connect(new GainNode(audio, { gain: 0.5 })).connect(tone)
      waves[1].connect(new GainNode(audio, { gain: 0.3 })).connect(tone)
      waves[2].connect(new GainNode(audio, { gain: 0.5 })).connect(chop.gain)
      grit.connect(new GainNode(audio, { gain: 0.35 })).connect(chop).connect(tone)
      tone.connect(out).connect(master!)
      for (const node of [...waves, grit]) node.start()
      blade = { waves, out, tone, grit }
    }
    const pitch = 46 + level * (level === 1 ? 72 : 128)
    blade.waves.forEach((wave, i) => wave.frequency.setTargetAtTime(pitch * [1, 1.98, 0.5][i] * vary(0.02), now, 0.06))
    blade.tone.frequency.setTargetAtTime(800 + level * 3400, now, 0.06)
    blade.out.gain.setTargetAtTime(0.2 + level * 0.36, now, 0.05)
  },
  chew: () => [0, 0.22, 0.44, 0.66].forEach((after) => burst(0.2, 0.07, 1500, { type: 'bandpass', sweep: 600, after })),
  wrap: () => [0, 0.3, 0.6].forEach((after) => burst(0.16, 0.2, 2600, { type: 'bandpass', sweep: 4200, after })),
  gulp: () => (note(190, 330, 0.12, 0.25, 'sine'), note(420, 620, 0.16, 0.12, 'sine', 0.1)),
  pin: () => (click(0, 4200, 0.3), note(3300, 3100, 0.12, 0.05), click(0.07, 2900, 0.35)),
  clang: () => clip('metal', { loud: 0.8, rate: vary(0.08) }) ? undefined : (note(1450, 1380, 0.16, 0.12, 'triangle'), click(0, 1900, 0.35)),
  alarm: () => {
    burst(0.6, 0.18, 3800, { type: 'highpass' })
    for (let i = 0; i < 6; i++) note(i % 2 ? 520 : 690, i % 2 ? 515 : 685, 0.24, 0.16, 'square', 0.15 + i * 0.27)
  },
  horn: (loud: number) => [0, 0.32].forEach((at) => [415, 523].forEach((tone) => note(tone, tone * 0.99, at ? 0.5 : 0.2, 0.09 * loud, 'sawtooth', at))),
  spot: () => (note(620, 940, 0.16, 0.16, 'triangle'), note(940, 930, 0.2, 0.12, 'triangle', 0.14)),
  crank: () => [0, 0.17, 0.34, 0.51, 0.68].forEach((at) => (burst(0.35, 0.12, 420, { after: at }), note(70, 95, 0.13, 0.4, 'sawtooth', at))),
  renew,
  engine: (level: number | null) => {
    const audio = ready()
    const now = audio.currentTime
    if (level === null) {
      if (motor && 'voices' in motor) {
        const { voices, out } = motor
        out.gain.setTargetAtTime(0, now, 0.08)
        for (const { source } of voices) source.stop(now + 0.5)
      } else motor?.wave.stop()
      motor = null
      return
    }
    const top = [0.28, 0.5, 0.75, 1.01].find((most) => level < most) ?? 1.01
    const low = { 0.28: 0, 0.5: 0.28, 0.75: 0.5, 1.01: 0.75 }[top]!
    const revs = level < 0.02 ? 0 : 0.18 + 0.72 * Math.min(1, (level - low * 0.55) / (top - low * 0.55))
    if (!motor) {
      const loops = each('engine')
      if (loops.length) {
        const tone = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 900 })
        const out = new GainNode(audio, { gain: 0.13 })
        tone.connect(out).connect(master!)
        const voices = loops.map(({ buffer }, i) => {
          const source = new AudioBufferSourceNode(audio, { buffer, loop: true, loopStart: 0.02, loopEnd: buffer.duration - 0.02 })
          const gain = new GainNode(audio, { gain: 0 })
          source.connect(gain).connect(tone)
          source.start()
          return { source, gain, at: i / Math.max(1, loops.length - 1) }
        })
        motor = { voices, out, tone }
      } else {
        const wave = new OscillatorNode(audio, { type: 'sawtooth', frequency: 45 })
        const soft = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 300 })
        wave.connect(soft).connect(new GainNode(audio, { gain: 0.3 })).connect(master!)
        wave.start()
        motor = { wave, soft }
      }
    }
    if ('voices' in motor) {
      const step = 1 / Math.max(1, motor.voices.length - 1)
      for (const { source, gain, at } of motor.voices) {
        gain.gain.setTargetAtTime(Math.sqrt(Math.max(0, 1 - Math.abs(revs - at) / step)), now, 0.05)
        source.playbackRate.setTargetAtTime(1 + (revs - at) * 0.5, now, 0.07)
      }
      motor.tone.frequency.setTargetAtTime(700 + revs * 3200, now, 0.08)
      return
    }
    motor.wave.frequency.setTargetAtTime(42 + revs * 83, now, 0.06)
    motor.soft.frequency.setTargetAtTime(260 + level * 700, now, 0.08)
  },
  hum: (level: number) => {
    if (!level && !drone) return
    const audio = ready()
    if (!drone) {
      const loud = new GainNode(audio, { gain: 0 })
      for (const [frequency, gain] of [[98, 0.5], [147.5, 0.3], [196.8, 0.18]]) {
        const wave = new OscillatorNode(audio, { type: 'triangle', frequency })
        wave.connect(new GainNode(audio, { gain })).connect(loud)
        wave.start()
      }
      loud.connect(master!)
      drone = loud
    }
    drone.gain.setTargetAtTime(level ** 1.5 * 0.35, audio.currentTime, 0.12)
  },
  empty: () => click(0, 3200, 0.25),
  load: (beat: Beat, gun: Gun) => {
    if (gun === 'crossbow') return spanning(beat)
    const { voice, rack } = SHOTS[gun]
    const heavy = rack === 'Machine guns' || rack === 'Launchers' || voice === 'shotgun' || voice === 'cannon' ? 0.72 : rack === 'Pistols' ? 1.25 : 1
    if (beat === 'lift') click(0, 1500 * heavy, 0.4)
    if (beat === 'catch') (click(0, 1150, 0.8), note(240, 110, 0.07, 0.3))
    if (beat === 'tug') (burst(0.7, 0.24, 700, { type: 'bandpass', sweep: 1900 }), [0.05, 0.11, 0.17].forEach((after) => note(62, 48, 0.05, 0.5, 'sawtooth', after)))
    if (beat === 'pour') [0, 0.16, 0.32, 0.48].forEach((after) => (note(230 * vary(0.1), 390, 0.1, 0.14, 'sine', after), burst(0.08, 0.1, 1100, { type: 'bandpass', sweep: 1700, after })))
    if (beat === 'stop') note(60, 26, 0.3, 0.4, 'sawtooth')
    if (beat === 'out') (click(0, 1900 * heavy, 0.4), burst(0.14, 0.12, 1300, { type: 'bandpass', sweep: 700, after: 0.02 }))
    if (beat === 'turn') (burst(0.16, 0.13, 700, { type: 'bandpass', sweep: 2100 }), click(0.1, 1500 * heavy, 0.3), burst(0.12, 0.07, 480, { type: 'bandpass', after: 0.13 }), click(0.15, 1050 * heavy, 0.38))
    if (beat === 'fresh' || beat === 'round') burst(0.09, 0.1, 900, { type: 'bandpass', sweep: 1500 })
    if (beat === 'in') (click(0, 1300 * heavy, 0.6), note(190 * heavy, 90, 0.06, 0.25), click(0.035, 2300 * heavy, 0.35))
    if (beat === 'load') (click(0, 1700, 0.4), click(0.05, 2500, 0.25))
    if (beat === 'open') (click(0, 1700 * heavy, 0.5), burst(0.12, 0.08, 2200, { type: 'bandpass', sweep: 1200 }))
    if (beat === 'close') (click(0, 2100 * heavy, 0.6), note(220 * heavy, 100, 0.05, 0.22))
  },
  casing: (shotgun: boolean, loud: number) => (shotgun ? note(480, 330, 0.05, 0.05 * loud, 'triangle') : (note(3900 + Math.random() * 900, 3700, 0.07, 0.035 * loud), note(5600 + Math.random() * 900, 5400, 0.04, 0.02 * loud))),
  clatter: () => (click(0, 1100, 0.3), click(0.09, 1500, 0.16)),
  buy: () => (note(660, 660, 0.09, 0.15), note(990, 990, 0.16, 0.15, 'sine', 0.08)),
  siren: () => {
    for (let i = 0; i < 3; i++) {
      note(620, 1250, 0.55, 0.12, 'sawtooth', i * 1.1)
      note(1250, 620, 0.55, 0.12, 'sawtooth', i * 1.1 + 0.55)
    }
  },
}

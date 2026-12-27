import type { Harm } from './harm'
import { SHOTS, type Gun, type Voice } from './goods'
import type { Beat } from './reload'
import { settings } from './settings'

let context: AudioContext | null = null
let hiss: AudioBuffer | null = null
let master: AudioNode | null = null
let output: GainNode | null = null
let street: AudioNode | null = null
let drone: GainNode | null = null
let motor: { wave: OscillatorNode; soft: BiquadFilterNode } | null = null

let stale = false
let heard = { at: 0, time: 0 }

function renew() {
  const old = context
  context = hiss = master = output = street = drone = motor = null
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
    squeeze.connect(new GainNode(context, { gain: 0.32 })).connect(new WaveShaperNode(context, { curve })).connect((output = new GainNode(context, { gain: settings.sound }))).connect(context.destination)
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
    const room = new ConvolverNode(context, { buffer: echo })
    const level = new GainNode(context, { gain: 0.55 })
    room.connect(level).connect(squeeze)
    street = room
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
  rocket: { crack: 0.7, body: 1.2, tone: 1500, deep: 1, long: 0.7, echo: 1.6, low: 120 },
}
const PITCH = new Map<Gun, number>([['stg44', 1.2], ['ak47', 0.98], ['bar1918', 0.8], ['m60', 0.66], ['mg42', 1.32]])

export const sounds = {
  shot: (gun: Gun) => {
    const { voice, wait, auto, kick } = SHOTS[gun]
    const { crack, body, tone, deep, long, echo, low } = VOICE[voice]
    if (!PITCH.has(gun)) PITCH.set(gun, 0.85 + ((gun.length * 37 + gun.charCodeAt(0) * 11 + gun.charCodeAt(1) * 5) % 30) / 100)
    const vary = PITCH.get(gun)! * (0.95 + Math.random() * 0.1)
    const punch = 1.5 + Math.min(0.9, kick * 14)
    const tail = (auto ? Math.min(long, wait * 2.4) : long) * (0.8 + Math.min(0.9, kick * 16))
    burst(crack * punch, 0.022, 5200 * vary, { type: 'highpass' })
    burst(body * punch, tail, (tone * 2.7 * vary) / (0.85 + kick * 9), { sweep: tone * 0.28, echo })
    note(low * vary, 38, tail * 0.75, deep * punch * (0.7 + Math.min(0.6, kick * 12)))
    if (voice === 'rocket') burst(0.9, 1.1, 900, { type: 'bandpass', sweep: 260, after: 0.03, echo: 0.8 })
    else click(0.03, 3400, 0.08)
  },
  volume: (level: number) => output?.gain.setTargetAtTime(level, output.context.currentTime, 0.02),
  hit: () => (burst(0.42, 0.055, 1500, { sweep: 420 }), note(210, 85, 0.06, 0.3)),
  head: () => (burst(0.6, 0.06, 3200, { sweep: 700 }), note(1250, 760, 0.07, 0.2, 'triangle'), note(180, 60, 0.09, 0.4)),
  down: () => (burst(0.5, 0.16, 520, { after: 0.2, sweep: 140 }), note(120, 42, 0.18, 0.5, 'sine', 0.2)),
  step: (loud: number) => burst(0.13 * loud, 0.07, 480 + Math.random() * 260, { sweep: 170 }),
  land: () => (burst(0.28, 0.1, 520, { sweep: 130 }), note(95, 45, 0.09, 0.22)),
  swap: () => (click(0, 1500, 0.22), click(0.09, 2300, 0.28)),
  open: () => (burst(0.2, 0.1, 900, { type: 'bandpass', sweep: 380 }), note(880, 870, 0.3, 0.07, 'triangle', 0.06), note(1175, 1165, 0.35, 0.06, 'triangle', 0.16)),
  close: () => burst(0.2, 0.1, 420, { type: 'bandpass', sweep: 220 }),
  move: () => click(0, 2900, 0.09),
  over: () => [196, 165, 131, 98].forEach((tone, i) => note(tone, tone * 0.97, 0.9, 0.24, 'triangle', i * 0.32)),
  blast: () => (burst(3.4, 1.3, 1800, { sweep: 90, echo: 2.4 }), note(95, 24, 1.1, 3.2), burst(0.5, 0.05, 4000, { type: 'highpass' })),
  jet: () => (burst(0.5, 1.1, 300, { type: 'bandpass', sweep: 1500 }), burst(2.2, 2.6, 1600, { sweep: 160, after: 0.9, echo: 1.4 })),
  nuke: () => (burst(4, 5, 900, { sweep: 50, echo: 3 }), note(60, 20, 4.5, 3.6), burst(1.6, 3.5, 300, { sweep: 60, after: 1.4 })),
  flash: () => (burst(1.3, 0.12, 6000, { echo: 1.6 }), note(3100, 3000, 1.6, 0.05)),
  ping: () => (note(4150, 4080, 0.55, 0.16, 'sine', 0.05), note(6230, 6150, 0.4, 0.09, 'sine', 0.05), click(0.04, 3800, 0.3)),
  rack: (style: 'bolt' | 'pump' | 'lever') => (style !== 'bolt' ? (click(0, 1500, 0.6), click(0.17, 1900, 0.6)) : (click(0, 2600, 0.4), click(0.1, 1800, 0.4), click(0.3, 2300, 0.45))),
  tick: () => note(740, 700, 0.05, 0.12, 'triangle'),
  pickup: () => [523, 659, 784, 1047].forEach((tone, i) => note(tone, tone, 0.3, 0.14, 'triangle', i * 0.08)),
  rise: () => note(90, 520, 0.9, 0.2, 'triangle'),
  swing: () => burst(0.22, 0.16, 700, { type: 'bandpass', sweep: 1900 }),
  thud: () => (burst(0.45, 0.1, 600), note(110, 45, 0.12, 0.5)),
  hurt: (harm: Harm) => {
    note(160, 70, 0.2, 0.35, 'triangle')
    if (harm === 'baton') burst(0.5, 0.09, 420)
  },
  chew: () => [0, 0.22, 0.44, 0.66].forEach((after) => burst(0.2, 0.07, 1500, { type: 'bandpass', sweep: 600, after })),
  wrap: () => [0, 0.3, 0.6].forEach((after) => burst(0.16, 0.2, 2600, { type: 'bandpass', sweep: 4200, after })),
  gulp: () => (note(190, 330, 0.12, 0.25, 'sine'), note(420, 620, 0.16, 0.12, 'sine', 0.1)),
  pin: () => (click(0, 4200, 0.3), note(3300, 3100, 0.12, 0.05), click(0.07, 2900, 0.35)),
  clang: () => (note(1450, 1380, 0.16, 0.12, 'triangle'), click(0, 1900, 0.35)),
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
    if (level === null) {
      motor?.wave.stop()
      motor = null
      return
    }
    if (!motor) {
      const wave = new OscillatorNode(audio, { type: 'sawtooth', frequency: 45 })
      const soft = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 300 })
      wave.connect(soft).connect(new GainNode(audio, { gain: 0.3 })).connect(master!)
      wave.start()
      motor = { wave, soft }
    }
    const gear = (level * 3.2) % 1
    motor.wave.frequency.setTargetAtTime(42 + level * 45 + gear * 38, audio.currentTime, 0.06)
    motor.soft.frequency.setTargetAtTime(260 + level * 700, audio.currentTime, 0.08)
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
    const { voice, rack } = SHOTS[gun]
    const heavy = rack === 'Machine guns' || rack === 'Launchers' || voice === 'shotgun' || voice === 'cannon' ? 0.72 : rack === 'Pistols' ? 1.25 : 1
    if (beat === 'lift') click(0, 1500 * heavy, 0.4)
    if (beat === 'out') (click(0, 1900 * heavy, 0.4), burst(0.14, 0.12, 1300, { type: 'bandpass', sweep: 700, after: 0.02 }))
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

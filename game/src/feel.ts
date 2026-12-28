export class Spring {
  value = 0
  speed = 0

  private pull: number
  private calm: number

  constructor(pull: number, calm: number) {
    this.pull = pull
    this.calm = calm
  }

  tune(pull: number, calm: number) {
    this.pull = pull
    this.calm = calm
  }

  push(peak: number) {
    this.speed += peak * this.pull * Math.E * (0.4 + 0.6 * this.calm)
  }

  step(delta: number, goal = 0) {
    const steps = Math.max(1, Math.ceil(delta * 240))
    const part = delta / steps
    for (let i = 0; i < steps; i++) {
      this.speed += (-this.pull * this.pull * (this.value - goal) - 2 * this.calm * this.pull * this.speed) * part
      this.value += this.speed * part
    }
    return this.value
  }
}

const clamp = (value: number, most: number) => Math.min(most, Math.max(-most, value))

export class Feel {
  private springs = {
    back: new Spring(30, 0.85),
    rise: new Spring(17, 0.6),
    twist: new Spring(16, 0.55),
    roll: new Spring(15, 0.5),
    shove: new Spring(12, 0.65),
    view: new Spring(15, 0.8),
    across: new Spring(11, 0.8),
    along: new Spring(11, 0.8),
    lean: new Spring(8, 0.9),
    dip: new Spring(13, 0.6),
    pace: new Spring(7, 1),
    sink: new Spring(11, 0.6),
    heave: new Spring(6.5, 1),
    stray: new Spring(6, 0.8),
  }
  private last: { yaw: number; pitch: number } | null = null
  private phase = 0
  private breath = 0
  private wasGrounded = true
  private fall = 0
  private squat = 0
  heft = 0.15

  get back() { return Math.min(0.085, Math.max(-0.01, this.springs.back.value)) }
  get rise() { return clamp(this.springs.rise.value, 0.42) }
  get twist() { return clamp(this.springs.twist.value, 0.16) }
  get roll() { return clamp(this.springs.roll.value, 0.25) }
  get shove() { return clamp(this.springs.shove.value, 0.2) }
  get view() { return clamp(this.springs.view.value, 0.16) }
  get across() { return this.springs.across.value }
  get along() { return this.springs.along.value }
  get lean() { return this.springs.lean.value }
  get dip() { return clamp(this.springs.dip.value, 0.2) }
  get pace() { return this.springs.pace.value }
  get stride() { return { side: Math.sin(this.phase), lift: -Math.abs(Math.cos(this.phase)) + 0.6 } }
  get tread() {
    const { heft, phase } = this
    const size = 0.85 + heft * 0.45
    return { side: Math.sin(phase) * size, lift: 0.1 - Math.cos(2 * phase - 0.3 * Math.sin(2 * phase)) * 0.5 * size }
  }
  get sink() { return this.springs.sink.value }
  get heave() { return Math.min(0.05, Math.max(0, this.springs.heave.value)) }
  get stray() { return clamp(this.springs.stray.value, 0.05) }
  get breathing() { return { side: Math.sin(this.breath * 0.63), lift: Math.sin(this.breath) } }

  fire(kick: number, long: boolean, random = Math.random) {
    const { back, rise, twist, roll, shove, view, heave, stray } = this.springs
    const { heft } = this
    const side = random() * 2 - 1
    back.push(long ? 0.013 + kick * 0.85 + heft * 0.013 : 0.01 + kick * 0.5)
    rise.push(long ? 0.018 + kick * 1.4 : 0.045 + kick * 3.4)
    twist.push(side * (0.004 + kick * 0.5))
    roll.push(-side * (0.012 + kick * 0.9))
    shove.push(kick * (long ? 1.9 : 0.8))
    view.push(kick * 0.85)
    if (long) heave.push(kick * 0.18 + heft * 0.0035)
    stray.push(side * (0.002 + kick * 0.12 + heft * 0.006))
  }

  knock(strength: number) {
    const { back, rise, roll } = this.springs
    back.push(strength * 0.006)
    rise.push(strength * 0.05)
    roll.push(-strength * 0.05)
  }

  update(delta: number, now: { yaw: number; pitch: number; speed: number; side: number; grounded: boolean; fall: number; squat?: number }) {
    const { heft } = this
    const { springs } = this
    const last = this.last ?? now
    const turned = Math.atan2(Math.sin(now.yaw - last.yaw), Math.cos(now.yaw - last.yaw))
    this.last = { yaw: now.yaw, pitch: now.pitch }
    const rate = Math.max(delta, 1e-4)
    for (const name of ['back', 'rise', 'twist', 'roll', 'shove', 'view', 'heave', 'stray'] as const) springs[name].step(delta)
    const trail = 0.6 + heft * 0.25
    for (const name of ['across', 'along'] as const) springs[name].tune(15 - heft * 4, 0.85 - heft * 0.27)
    springs.across.step(delta, clamp((turned / rate) * 0.028, 0.11) * trail)
    springs.along.step(delta, clamp(((now.pitch - last.pitch) / rate) * 0.028, 0.09) * trail)
    const squat = now.squat ?? 0
    const rising = (now.grounded ? 0 : now.fall) - ((squat - this.squat) / rate) * 0.62
    this.squat = squat
    springs.sink.tune(13 - heft * 4, 0.62)
    springs.sink.step(delta, clamp(-rising * 0.009, 0.026) * (0.55 + heft * 0.6))
    springs.lean.step(delta, clamp(now.side * 0.014, 0.08))
    springs.pace.step(delta, now.grounded ? now.speed : 0)
    if (now.grounded && !this.wasGrounded) springs.dip.push(Math.min(0.2, -this.fall * 0.016))
    this.fall = now.fall
    this.wasGrounded = now.grounded
    springs.dip.step(delta)
    this.phase += (now.speed * delta * Math.PI) / (0.75 + now.speed * 0.17)
    this.breath += delta * 1.7
  }
}

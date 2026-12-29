import type { Controls } from './pedals'

export interface Motion {
  speed: number
  side: number
  gas: number
  brake: number
  wheel: number
  hold: number
}

export const [BACK, FAST] = [7, 23]
export const CRUISE = 0.7
const [PULL, STOP, LOCKED, SLIDING] = [9.5, 20, 18, 7]
const [EASY, EAGER, OFF] = [1.3, 3, 6]
const [SOFT, SLAM] = [0.12, 1.7]
const [ROLLING, COASTING] = [0.05, 0.28]
const [TURN, STIFF] = [1.9, 0.55]
const [HOLD, HEAVY, LOOSE] = [11, 5, 1.7]
const [STEERED, CENTERED, REGAIN] = [5.5, 9, 5]
const [TUCKED, SWUNG] = [1.3, 1.7]
const CARRIED = 0.5

const toward = (from: number, to: number, step: number) => from + Math.max(-step, Math.min(step, to - from))
const within = (value: number, most = 1) => Math.min(most, Math.max(-most, value))

export const still = (speed = 0): Motion => ({ speed, side: 0, gas: 0, brake: 0, wheel: 0, hold: HOLD })

export function handle(was: Motion, { throttle, steer, brake: locked, floor }: Controls, [push, bend]: [number, number], alive: boolean, fast: number, cruise: number, delta: number): Motion & { turned: number; skid: number } {
  const wanted = locked ? 0 : within(throttle + push)
  const analog = push !== 0 && throttle === 0
  const stopping = wanted * was.speed < 0 && Math.abs(was.speed) > 0.3
  const pressed = stopping || !alive ? 0 : Math.abs(wanted) * (floor || analog || wanted < 0 ? 1 : CRUISE)
  const gas = toward(was.gas, pressed, (pressed < was.gas ? OFF : analog ? OFF : floor ? EAGER : EASY) * delta)
  const brake = !stopping ? 0 : analog ? Math.abs(wanted) : Math.min(1, Math.max(SOFT, was.brake + SLAM * delta))
  const limit = floor || analog ? fast : cruise
  let { speed, side } = was
  if (locked) speed -= within(speed, (Math.abs(steer + bend) > 0.2 ? SLIDING : LOCKED) * delta)
  else if (stopping) speed -= within(speed, STOP * brake * delta)
  else if (wanted < 0) speed = Math.max(-BACK, speed - PULL * gas * delta)
  else if (speed < limit) speed = Math.min(limit, speed + PULL * gas * (1 - Math.max(0, speed) / (limit * 1.35)) * delta)
  speed *= Math.exp(-delta * (gas && speed <= limit ? ROLLING : COASTING))
  speed = Math.min(fast, Math.max(-BACK, speed))
  const aim = within(steer + bend)
  const wheel = bend ? aim : toward(was.wheel, aim, (aim * was.wheel < 0 || Math.abs(aim) < Math.abs(was.wheel) ? CENTERED : STEERED) * delta)
  const quick = Math.abs(speed)
  const bite = Math.min(1, quick / 6) * Math.sign(speed) * (1 - (STIFF * Math.min(FAST, quick)) / FAST) * Math.min(1, FAST / (quick || 1))
  const turned = wheel * bite * TURN * (locked ? SWUNG : 1 + (TUCKED - 1) * brake) * delta
  const [across, ahead] = [Math.sin(turned), Math.cos(turned)]
  ;[speed, side] = [speed * ahead + side * across, side * ahead - speed * across]
  const sought = locked ? LOOSE : HOLD + (HEAVY - HOLD) * (quick > 8 ? brake : 0)
  const hold = sought < was.hold ? sought : toward(was.hold, sought, REGAIN * delta)
  const kept = side * Math.exp(-hold * delta)
  if (gas && speed > 0 && speed < limit) speed = Math.min(limit, speed + (Math.abs(side) - Math.abs(kept)) * CARRIED)
  const skid = Math.min(1, Math.max(0, (Math.abs(kept) - 1.6) / 4, locked ? (quick - 3) / 8 : 0, brake > 0.7 ? (quick - 5) / 8 : 0, floor && gas > 0.3 && quick > 0.5 && quick < 4 ? 0.45 : 0))
  return { speed, side: kept, gas, brake, wheel, hold, turned, skid }
}

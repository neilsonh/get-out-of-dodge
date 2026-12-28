import { pause } from './breath.ts'

let going = false
const waiting: (() => void)[] = []

export function start() {
  going = true
}

export const turn = () => (going ? new Promise<void>((done) => waiting.push(done)) : pause())

export const next = () => waiting.shift()?.()

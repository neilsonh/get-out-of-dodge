import { pause } from './breath.ts'

const LONGEST = 250

let going = false
const waiting: (() => void)[] = []

export function start() {
  going = true
}

const queued = () =>
  new Promise<void>((done) => {
    const late = setTimeout(() => {
      waiting.splice(waiting.indexOf(go), 1)
      done()
    }, LONGEST)
    const go = () => {
      clearTimeout(late)
      done()
    }
    waiting.push(go)
  })

export const turn = () => (going ? queued() : pause())

export const next = () => waiting.shift()?.()

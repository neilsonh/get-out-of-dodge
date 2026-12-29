import { hear, say } from './line'
import type { Build, Place } from './places'

export type Order = { turn: number; kind: 'drop'; place: Omit<Place, 'id'> } | { turn: number; kind: 'stop' | 'look' }
export type Answer = { turn: number; build: Build | null }

const waiting = new Map<number, (build: Build | null) => void>()
let turn = 0

hear<Answer>('desk:answer', ({ turn, build }) => {
  waiting.get(turn)?.(build)
  waiting.delete(turn)
})

function send(order: Order) {
  return new Promise<Build | null>((done) => {
    waiting.set(order.turn, done)
    say('desk:order', order)
  })
}

export const drop = (place: Omit<Place, 'id'>) => send({ turn: ++turn, kind: 'drop', place })
export const stop = () => send({ turn: ++turn, kind: 'stop' })
export const look = () => send({ turn: ++turn, kind: 'look' })

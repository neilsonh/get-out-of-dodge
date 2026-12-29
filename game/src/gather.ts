import { Party } from './party'
import type { Pose } from './pose'
import { wire } from './meeting'

const [BEAT, LOOK, PATIENCE] = [50, 100, 30000]

export function steady(every: number, run: () => void) {
  const source = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${every})`], { type: 'text/javascript' }))
  const worker = new Worker(source)
  worker.onmessage = run
  return () => (worker.terminate(), URL.revokeObjectURL(source))
}

export async function gather(room: string, hosting: boolean, town: string, seed: number, own: () => [pose: Pose | null, self?: unknown, news?: () => unknown]) {
  const party = new Party(wire('party', room), hosting, town, seed)
  steady(BEAT, () => party.beat(...own()))
  addEventListener('pagehide', () => party.leave())
  const until = performance.now() + PATIENCE
  while (party.seat === null && !party.refused && performance.now() < until) await new Promise((done) => setTimeout(done, LOOK))
  return party.seat === null ? null : party
}

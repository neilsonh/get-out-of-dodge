import { fresh } from './headlines'
import { Party } from './party'
import type { Pose } from './pose'
import { windows } from './wire'

const [BEAT, LOOK] = [50, 100]

export function steady(every: number, run: () => void) {
  const source = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${every})`], { type: 'text/javascript' }))
  const worker = new Worker(source)
  worker.onmessage = run
  return () => (worker.terminate(), URL.revokeObjectURL(source))
}

export async function gather(room: string, hosting: boolean, town: string, own: () => [pose: Pose | null, self?: unknown, news?: () => unknown]) {
  const party = new Party(windows(room), hosting, town, fresh())
  steady(BEAT, () => party.beat(...own()))
  addEventListener('pagehide', () => party.leave())
  while (party.seat === null && !party.refused) await new Promise((done) => setTimeout(done, LOOK))
  return party.seat === null ? null : party
}

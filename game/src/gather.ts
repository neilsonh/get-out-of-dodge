import { fresh } from './headlines'
import { Party } from './party'
import type { Pose } from './pose'
import { windows } from './wire'

const [BEAT, LOOK] = [50, 100]

export async function gather(room: string, hosting: boolean, town: string, own: () => [pose: Pose | null, self?: unknown, news?: () => unknown]) {
  const party = new Party(windows(room), hosting, town, fresh())
  setInterval(() => party.beat(...own()), BEAT)
  addEventListener('pagehide', () => party.leave())
  while (party.seat === null && !party.refused) await new Promise((done) => setTimeout(done, LOOK))
  return party.seat === null ? null : party
}

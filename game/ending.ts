import { setTimeout as pause } from 'node:timers/promises'

const BEAT = 40
const POLITE = 6

export async function endGroup(leader: number) {
  if (!Number.isSafeInteger(leader) || leader <= 1) throw new RangeError('not a build')
  for (let beat = 0; ; beat++) {
    try {
      process.kill(-leader, beat < POLITE ? 'SIGTERM' : 'SIGKILL')
    } catch {
      return
    }
    await pause(BEAT)
  }
}

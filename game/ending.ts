import { execFile, type ChildProcess } from 'node:child_process'
import { setTimeout as pause } from 'node:timers/promises'

const BEAT = 40
const POLITE = 6
const WINDOWS = process.platform === 'win32'

export const APART = WINDOWS ? { windowsHide: true } : { detached: true }

function real(leader: number) {
  if (!Number.isSafeInteger(leader) || leader <= 1) throw new RangeError('not a build')
}

export async function endGroup(leader: number) {
  real(leader)
  for (let beat = 0; ; beat++) {
    try {
      process.kill(-leader, beat < POLITE ? 'SIGTERM' : 'SIGKILL')
    } catch {
      return
    }
    await pause(BEAT)
  }
}

export async function endTree(leader: number, run: typeof execFile = execFile) {
  real(leader)
  await new Promise<void>((done) => run('taskkill', ['/pid', String(leader), '/t', '/f'], { windowsHide: true }, () => done()))
}

export async function endAll(child: Pick<ChildProcess, 'pid' | 'exitCode' | 'signalCode'>, windows = WINDOWS, [group, tree] = [endGroup, endTree]) {
  if (!child.pid) return
  if (!windows) return group(child.pid)
  if (child.exitCode === null && child.signalCode === null) await tree(child.pid)
}

import { spawn } from 'node:child_process'
import { join } from 'node:path'
import type { Home } from './home.ts'
import { listen, type Note } from './log.ts'
import type { Health } from './src/health.ts'

const FAILED = /^(builder|photos) \S+ failed\b/

export function checkUp(home: Home, note: Note) {
  if (!home.app) return { read: (): Health => ({ builder: 'ok', photos: 'ok' }), stop: () => undefined }
  let stopped = false
  let health: Health = { builder: 'checking', photos: 'checking' }
  const [reached, failed] = [new Set<string>(), new Set<string>()]
  const child = spawn(home.python, [join(home.program, 'builder', 'ready.py')], { cwd: home.data, env: { ...home.env, PYTHONWARNINGS: 'ignore' }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  const settle = (part: keyof Health, over: boolean) => (failed.has(part) ? 'failed' : reached.has(part) ? 'ok' : over ? 'failed' : 'checking')
  const judge = (over = false) => (health = { builder: settle('builder', over), photos: settle('photos', over) })
  listen(child.stdout, (line) => {
    note('check', line)
    const part = line.match(FAILED)?.[1]
    if (part) failed.add(part)
    if (line.startsWith('done ')) reached.add(line.trim().slice(5))
    judge()
  })
  listen(child.stderr, (line) => note('check', line))
  child.on('error', (error) => note('check', error.message))
  child.on('close', (code) => {
    if (stopped) return
    if (code) note('check', `ended with ${code}`)
    judge(true)
  })
  return {
    read: () => health,
    stop() {
      stopped = true
      child.kill()
    },
  }
}

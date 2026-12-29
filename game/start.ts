import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { findHome } from './home.ts'
import { serve } from './serve.ts'

const home = findHome()
if (!existsSync(join(home.built, 'index.html'))) throw new Error(`no built game in ${home.built}`)
const game = await serve(home, process.argv[2] ? Number(process.argv[2]) : undefined)
console.log(game.url)
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, () => void game.close())

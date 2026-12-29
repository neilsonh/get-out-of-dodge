import file from './stops.json?url'
import type { Stop } from './detours'

let asked: Promise<Stop[]> | null = null

export const stops = () => (asked ??= fetch(file).then((reply) => (reply.ok ? reply.json() : [])).catch(() => []))

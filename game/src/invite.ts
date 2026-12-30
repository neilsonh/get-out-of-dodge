import { LONG, spaced, typed } from './group.ts'

const CLOUD = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.){1,3}workers\.dev$/
const LOCAL = /^127\.0\.0\.1:\d{2,5}$/

export function helperOf(text: string, local = false): string | null {
  const name = text.trim().toLowerCase().replace(/^(https|wss):\/\//, '').replace(/\/+$/, '')
  return CLOUD.test(name) || (local && LOCAL.test(name)) ? name : null
}

export const roomOf = (helper: string, code: string) => `${LOCAL.test(helper) ? 'ws' : 'wss'}://${helper}/room/${code}`
export const inviteOf = (code: string, helper: string) => `${spaced(code)}@${helper}`

export function readInvite(text: string, known: string, local = false): { code: string; helper: string } | null {
  const [front, back, ...more] = text.trim().split('@')
  const code = typed(front)
  const helper = helperOf(back ?? known, local)
  return code.length === LONG && helper && !more.length ? { code, helper } : null
}

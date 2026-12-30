import { coin, type Trip } from './group'

export interface Membership {
  code: string
  helper: string
  hosting: boolean
  id: string
  pass: string
  approved?: string[]
  trip?: Trip
}

const [KEPT, MIC] = ['group', 'mic']

export function membership(): Membership | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEPT) ?? 'null')
  } catch {
    return null
  }
}

export const enlist = (given: Pick<Membership, 'hosting' | 'helper'> & { code?: string }) => {
  const dice = (most: number) => crypto.getRandomValues(new Uint32Array(1))[0] % most
  sessionStorage.setItem(KEPT, JSON.stringify({ code: given.code ?? coin(dice), helper: given.helper, hosting: given.hosting, id: crypto.randomUUID(), pass: crypto.randomUUID() } satisfies Membership))
}

export const briefed = (trip: Trip | undefined) => sessionStorage.setItem(KEPT, JSON.stringify({ ...membership(), trip }))
export const approved = (pass: string) => membership()?.approved?.includes(pass) ?? false
export const approve = (pass: string) => sessionStorage.setItem(KEPT, JSON.stringify({ ...membership(), approved: [...(membership()?.approved ?? []), pass] }))
export const quit = () => [KEPT, MIC].forEach((name) => sessionStorage.removeItem(name))
export const micKept = () => sessionStorage.getItem(MIC) === 'on'
export const keepMic = (on: boolean) => sessionStorage.setItem(MIC, on ? 'on' : 'off')
export const follows = () => membership()?.hosting === false
export const doorway = () => {
  const mine = membership()
  return mine ? `&party=${mine.code}${mine.hosting ? '&host' : ''}` : ''
}

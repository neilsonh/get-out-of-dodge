export interface Character {
  code: string | null
  label: string
  sleeve: string
  capped?: boolean
}

export interface Guise {
  who: number
  worn: number
  cop: boolean
}

export const CHARACTERS: Character[] = [
  { code: null, label: 'Field jacket', sleeve: '#57513f' },
  { code: 'm112', label: 'Plaid shirt', sleeve: '#8c2a2c', capped: true },
  { code: 'm007', label: 'Denim jacket', sleeve: '#33415a' },
  { code: 'm009', label: 'Vest', sleeve: '#2f3d2c' },
  { code: 'f009', label: 'Cardigan', sleeve: '#5d5343' },
  { code: 'f001', label: 'Pink shirt', sleeve: '#b9566c' },
]

export const known = (who: unknown): who is number => Number.isInteger(who) && (who as number) >= 0 && (who as number) < CHARACTERS.length

export function untaken(wanted: number, taken: number[]) {
  if (!taken.includes(wanted)) return wanted
  return CHARACTERS.findIndex((_, who) => !taken.includes(who))
}

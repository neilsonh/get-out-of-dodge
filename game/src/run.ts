export const CLOSED = 600
export const HOP = 190
export const NEAR = 10
export const NEEDED = 1
export const [CALLED, CALLS] = [2, 3]
export const [CHEW, JOLT] = [1.1, 20]

export const COUNTRIES = { mexico: 'Mexico', canada: 'Canada' } as const
export type Country = keyof typeof COUNTRIES

export const open = (fromStart: number) => fromStart > CLOSED
export const townsFor = (miles: number) => Math.max(0, Math.ceil(miles / HOP)) + 1
export const ready = (stayed: number, away: number) => stayed >= NEEDED && away <= NEAR
export const covered = (left: number, total: number) => (total > 0 ? Math.min(1, Math.max(0, 1 - left / total)) : 0)

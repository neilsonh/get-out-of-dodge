export const CLOSED = 600
export const HOP = 190
export const NEAR = 10
export const NEEDED = 1
export const [CALLED, CALLS] = [2, 3]
export const [CHEW, JOLT] = [2.5, 20]
export const STORE_TOP = 4300
export const [OUTFIT, OUTFIT_BREAK, OUTFIT_ROUNDS] = [400, 45, 1]
export const [KITCHENS, DISHES] = [6, 2]
export const STAGES = 5
export const [STAGE_PRESSURE, ROUND_PRESSURE, MOST_PRESSURE] = [2, 1.5, 30]
export const [STAGE_HEALTH, ROUND_HEALTH] = [1, 0.5]
export const [BATON_FROM, BATON_RISE, BATON_MOST] = [5, 0.35, 2.5]
export const [GAS, PAY_RISE] = [10, 0.25]
export const [FIRST_BREAK, LATER_BREAK, LEAST_BREAK, BREAK_KEPT] = [120, 90, 15, 0.8]

export const DRIVES = false
export const [SHORTEST, HIGHWAY] = [6, 36]

export const COUNTRIES = { mexico: 'Mexico', canada: 'Canada' } as const
export type Country = keyof typeof COUNTRIES

export const open = (fromStart: number) => fromStart > CLOSED
export const townsFor = (miles: number) => Math.max(0, Math.ceil(miles / HOP)) + 1
export const ready = (stayed: number, away: number) => stayed >= NEEDED && away <= NEAR
export const stageAt = (total: number, left: number) => 1 + (STAGES - 1) * Math.min(1, Math.max(0, (total - left) / (total - NEAR)))
export const pressure = (stage: number, round: number) => Math.min(MOST_PRESSURE, Math.floor(STAGE_PRESSURE * (stage - 1)) + Math.floor(ROUND_PRESSURE ** (round - 1)))
export const toughness = (stage: number, round: number) => 1 + Math.floor(STAGE_HEALTH * (stage - 1) + ROUND_HEALTH * (round - 1))
export const chaseFor = (threat: number) => {
  const share = Math.min(1, threat / MOST_PRESSURE)
  return { hits: Math.round(4 + 6 * share), hurt: 0.75 + 0.75 * share, rest: 1.4 - 0.8 * share, after: Math.round(700 - 400 * share) }
}
export const baton = (level: number) => Math.min(BATON_MOST, 1 + Math.max(0, level - BATON_FROM) * BATON_RISE)
export const gasFor = (stage: number) => Math.round(GAS * stage)
export const payFor = (stage: number) => Math.round((1 + PAY_RISE * (stage - 1)) * 10) / 10
export const breakFor = (first: boolean, survived: number) => Math.max(LEAST_BREAK, Math.round((first ? FIRST_BREAK : LATER_BREAK) * BREAK_KEPT ** survived))
export const covered = (left: number, total: number) => (total > 0 ? Math.min(1, Math.max(0, 1 - left / total)) : 0)

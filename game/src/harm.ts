export type Harm = 'baton' | 'pistol' | 'rifle' | 'blast' | 'crash'

export const HARM: Record<Harm, { damage: number; bleeds: number; spares: number }> = {
  baton: { damage: 28, bleeds: 0, spares: 0 },
  pistol: { damage: 14, bleeds: 0.3, spares: 0 },
  rifle: { damage: 20, bleeds: 0.45, spares: 0 },
  blast: { damage: 60, bleeds: 0.8, spares: 0 },
  crash: { damage: 30, bleeds: 0, spares: 10 },
}

export const GRACE = 0.65
export const BLEED = { lasts: 30, drip: 1, spares: 10 }
export const REST = { after: 4.5, rate: 20, share: 0.5 }

const [BUMP, SMASH] = [7, 23]

export const dent = (speed: number) => Math.min(1, Math.max(0, (speed - BUMP) / (SMASH - BUMP)))

export const force = (harm: Harm, share: number, luck: number) => HARM[harm].damage * share * (0.85 + 0.3 * luck)

export const bearing = (yaw: number, x: number, z: number) => Math.atan2(x * Math.cos(yaw) - z * Math.sin(yaw), -x * Math.sin(yaw) - z * Math.cos(yaw))

const FACES = import.meta.glob('./faces/*.webp', { query: '?url', import: 'default', eager: true }) as Record<string, string>

export const portrait = (who: number) => FACES[`./faces/${who}.webp`]

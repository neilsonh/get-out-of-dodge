import { start } from './onset'

const files = import.meta.glob('./clips/*.m4a', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const RATE = 48000

const kept = new Map<string, { buffer: AudioBuffer; from: number }[]>()
const last = new Map<string, number>()
let loading: Promise<unknown> | null = null

export function load() {
  loading ??= Promise.all(
    Object.entries(files).map(async ([path, url]) => {
      try {
        const data = await (await fetch(url)).arrayBuffer()
        const buffer = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(data)
        return { path, buffer, from: Math.max(0, start(buffer.getChannelData(0)) / buffer.sampleRate - 0.001) }
      } catch {
        return null
      }
    }),
  ).then((clips) => {
    for (const clip of clips.sort((a, b) => (a && b ? a.path.localeCompare(b.path, 'en', { numeric: true }) : 0))) {
      if (!clip) continue
      const name = clip.path.replace(/^.*\/|-\d+\.m4a$/g, '')
      kept.set(name, [...(kept.get(name) ?? []), { buffer: clip.buffer, from: clip.from }])
    }
  })
  return loading
}

export function pick(name: string, random = Math.random) {
  const all = kept.get(name)
  if (!all) return null
  let index = Math.floor(random() * all.length)
  if (all.length > 1 && index === last.get(name)) index = (index + 1) % all.length
  last.set(name, index)
  return all[index]
}

export const each = (name: string) => kept.get(name) ?? []

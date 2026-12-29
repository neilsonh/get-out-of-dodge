import { hear, say } from './line'
import type { WallPhoto } from './town'
import type { Tones } from './wallphotos'

export interface Whereabouts {
  town: string
  x: number
  z: number
  room: 0 | 1 | 2 | 3
}

export interface News {
  town: string
  walls: WallPhoto[]
  tones: Tones
}

const EVERY = 1000

export function roam(town: string, where: () => Omit<Whereabouts, 'town'>, heard: (news: News) => void) {
  hear<News>('desk:walls', (news) => {
    if (news.town === town) heard(news)
  })
  const tell = () => {
    if (!document.hidden) say('desk:near', { town, ...where() } satisfies Whereabouts)
  }
  setInterval(tell, EVERY)
  tell()
}

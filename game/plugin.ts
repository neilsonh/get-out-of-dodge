import type { Plugin } from 'vite'
import { openDesk } from './desk.ts'
import { findHome } from './home.ts'
import type { Order } from './src/orders.ts'
import type { Whereabouts } from './src/roam.ts'

export function desk(): Plugin {
  return {
    name: 'desk',
    configureServer(server) {
      const desk = openDesk(findHome(), (news) => server.ws.send('desk:walls', news))
      server.middlewares.use('/desk', (request, reply) => void desk.answer(request, reply))
      server.ws.on('desk:order', async (order: Order, page) => page.send('desk:answer', await desk.order(order)))
      server.ws.on('desk:near', (where: Whereabouts, page) => desk.near(where, page))
      server.httpServer?.on('close', () => void desk.close())
    },
  }
}

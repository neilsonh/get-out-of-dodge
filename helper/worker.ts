import { DurableObject } from 'cloudflare:workers'
import { fresh, Room, type Line, type Note } from './room.ts'

const CODE = /^\/room\/([A-HJ-KM-NP-Z2-9]{8})$/
const HOME = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
const AWAY = 180000

export class Meeting extends DurableObject {
  private ended = new Set<WebSocket>()

  private line(socket: WebSocket): Line {
    const note = socket.deserializeAttachment() as Note
    return {
      note,
      keep: () => socket.serializeAttachment(note),
      tell: (letter) => {
        try {
          socket.send(JSON.stringify(letter))
        } catch {}
      },
      end: () => {
        this.ended.add(socket)
        socket.close(1000)
      },
    }
  }

  private room(own?: { socket: WebSocket; line: Line }) {
    return new Room(() => this.ctx.getWebSockets().filter((socket) => !this.ended.has(socket) && socket.readyState === WebSocket.OPEN).map((socket) => (socket === own?.socket ? own.line : this.line(socket))), {
      key: async () => (await this.ctx.storage.get<string>('key')) ?? null,
      claim: (key) => this.ctx.storage.put('key', key),
      wipe: () => this.ctx.storage.deleteAll(),
    })
  }

  async fetch() {
    if (!this.room().opens(Date.now())) return new Response(null, { status: 429 })
    const [client, server] = Object.values(new WebSocketPair())
    server.serializeAttachment(fresh(Date.now()))
    this.ctx.acceptWebSocket(server)
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(socket: WebSocket, text: string | ArrayBuffer) {
    if (this.ended.has(socket)) return
    const line = this.line(socket)
    await this.room({ socket, line }).hear(line, text)
  }

  async webSocketClose(socket: WebSocket) {
    const note = socket.deserializeAttachment() as Note
    const room = this.room({ socket, line: this.line(socket) })
    this.ended.add(socket)
    room.left(note)
    this.ended.delete(socket)
    if (note.role === 'host' && !this.room().host && (await this.ctx.storage.get('key'))) await this.ctx.storage.setAlarm(Date.now() + AWAY)
  }

  async webSocketError(socket: WebSocket) {
    await this.webSocketClose(socket)
  }

  async alarm() {
    const room = this.room()
    if (!room.host) await room.close()
  }
}

export default {
  async fetch(request: Request, env: { MEETINGS: DurableObjectNamespace<Meeting> }) {
    const code = CODE.exec(new URL(request.url).pathname)?.[1]
    if (!code || request.headers.get('upgrade') !== 'websocket' || !HOME.test(request.headers.get('origin') ?? '')) return new Response(null, { status: 404 })
    return env.MEETINGS.get(env.MEETINGS.idFromName(code)).fetch(request)
  },
}

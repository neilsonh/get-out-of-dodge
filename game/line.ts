import { createHash } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'

const MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const LONGEST = 65_536
const [MORE, TEXT, CLOSE, PING, PONG] = [0, 1, 8, 9, 10]

export interface Line {
  send: (name: string, data: unknown) => void
}

function framed(kind: number, content: Buffer) {
  const size = content.length
  const head = size < 126 ? Buffer.from([0x80 | kind, size]) : Buffer.alloc(size < 65_536 ? 4 : 10)
  if (size >= 126) {
    head[0] = 0x80 | kind
    head[1] = size < 65_536 ? 126 : 127
    if (size < 65_536) head.writeUInt16BE(size, 2)
    else head.writeBigUInt64BE(BigInt(size), 2)
  }
  return Buffer.concat([head, content])
}

function* frames(heard: { rest: Buffer }) {
  for (;;) {
    const { rest } = heard
    if (rest.length < 2) return
    const short = rest[1] & 127
    const wide = short === 126 ? 2 : short === 127 ? 8 : 0
    const from = 2 + wide + 4
    if (rest.length < from) return
    const size = wide === 2 ? rest.readUInt16BE(2) : wide === 8 ? Number(rest.readBigUInt64BE(2)) : short
    if (!(rest[1] & 128) || size > LONGEST) throw new RangeError('not a page')
    if (rest.length < from + size) return
    const mask = rest.subarray(from - 4, from)
    const plain = Buffer.from(rest.subarray(from, from + size))
    for (let i = 0; i < size; i++) plain[i] ^= mask[i & 3]
    heard.rest = rest.subarray(from + size)
    yield { last: Boolean(rest[0] & 128), kind: rest[0] & 15, content: plain }
  }
}

export function openLine(request: IncomingMessage, socket: Duplex, hear: (name: string, data: unknown, line: Line) => void) {
  const key = request.headers['sec-websocket-key']
  if (request.headers.upgrade?.toLowerCase() !== 'websocket' || !key) return void socket.destroy()
  const accept = createHash('sha1').update(key + MAGIC).digest('base64')
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
  const line: Line = { send: (name, data) => void (socket.writable && socket.write(framed(TEXT, Buffer.from(JSON.stringify({ name, data }))))) }
  const heard = { rest: Buffer.alloc(0) }
  let said: Buffer[] = []
  socket.on('error', () => socket.destroy())
  socket.on('data', (piece: Buffer) => {
    heard.rest = Buffer.concat([heard.rest, piece])
    try {
      for (const { last, kind, content } of frames(heard)) {
        if (kind === CLOSE) return void socket.end(framed(CLOSE, content))
        if (kind === PING) socket.write(framed(PONG, content))
        if (kind !== TEXT && kind !== MORE) continue
        said.push(content)
        if (said.reduce((sum, { length }) => sum + length, 0) > LONGEST) throw new RangeError('too long')
        if (!last) continue
        const { name, data } = JSON.parse(Buffer.concat(said).toString())
        said = []
        hear(name, data, line)
      }
    } catch {
      socket.destroy()
    }
  })
  return line
}

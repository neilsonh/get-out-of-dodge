export interface Note {
  id: string
  role: 'new' | 'waiting' | 'in' | 'host'
  name: string
  pass: string
  heard: number
  since: number
}

export interface Line {
  note: Note
  keep(): void
  tell(letter: unknown): void
  end(): void
}

export interface Store {
  key(): Promise<string | null>
  claim(key: string): Promise<void>
  wipe(): Promise<void>
}

export const [LINES, GUESTS, LETTERS, LONGEST, SHY] = [12, 3, 400, 16384, 20000]
const [ID, SECRET] = [/^[0-9a-f-]{36}$/, /^[0-9a-f-]{36}$/]

export const fresh = (now: number): Note => ({ id: '', role: 'new', name: '', pass: '', heard: 0, since: now })
export const named = (name: unknown) => (typeof name === 'string' ? name.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 16) : '')

export class Room {
  private lines: () => Line[]
  private store: Store

  constructor(lines: () => Line[], store: Store) {
    this.lines = lines
    this.store = store
  }

  get host() {
    return this.lines().find(({ note }) => note.role === 'host') ?? null
  }

  private get inside() {
    return this.lines().filter(({ note }) => note.role === 'in' || note.role === 'host')
  }

  opens(now: number) {
    for (const line of this.lines()) if (line.note.role === 'new' && now - line.note.since > SHY) line.end()
    return this.lines().length < LINES
  }

  async hear(line: Line, text: unknown) {
    line.note.heard++
    line.keep()
    if (typeof text !== 'string' || text.length > LONGEST || line.note.heard > LETTERS) return line.end()
    let letter: Record<string, unknown>
    try {
      letter = JSON.parse(text)
    } catch {
      return line.end()
    }
    if (typeof letter !== 'object' || letter === null) return line.end()
    const { role } = line.note
    if (role === 'new') return letter.kind === 'host' ? this.open(line, letter) : letter.kind === 'join' ? this.knock(line, letter) : line.end()
    if (letter.kind === 'signal' && (role === 'in' || role === 'host')) return this.inside.find(({ note }) => note.id === letter.to && note !== line.note)?.tell({ kind: 'signal', from: line.note.id, data: letter.data })
    if (role !== 'host') return
    if (letter.kind === 'close') return this.close()
    const guest = this.lines().find(({ note }) => note.role === 'waiting' && note.id === letter.id)
    if (!guest) return
    if (letter.kind === 'deny') {
      guest.tell({ kind: 'denied' })
      guest.end()
    }
    if (letter.kind === 'admit') this.admit(guest)
  }

  private place(line: Line, letter: Record<string, unknown>, role: Note['role']) {
    const { id, pass } = letter
    if (typeof id !== 'string' || !ID.test(id) || typeof pass !== 'string' || !SECRET.test(pass)) return false
    if (this.lines().some(({ note }) => note.id === id && note.pass !== pass)) return false
    for (const old of this.lines()) if (old !== line && old.note.pass === pass) old.end()
    Object.assign(line.note, { id, pass, role, name: named(letter.name) })
    line.keep()
    return true
  }

  private async open(line: Line, letter: Record<string, unknown>) {
    const key = await this.store.key()
    if (key !== null && key !== letter.pass) {
      line.tell({ kind: 'taken' })
      return line.end()
    }
    if (!this.place(line, letter, 'host')) return line.end()
    if (key === null) await this.store.claim(line.note.pass)
    this.enter(line)
    for (const { note } of this.lines()) if (note.role === 'waiting') this.announce(line, note)
  }

  private async knock(line: Line, letter: Record<string, unknown>) {
    if ((await this.store.key()) === null) {
      line.tell({ kind: 'missing' })
      return line.end()
    }
    if (!this.place(line, letter, 'waiting')) return line.end()
    line.tell({ kind: 'waiting' })
    if (this.host) this.announce(this.host, line.note)
  }

  private announce(host: Line, { id, name, pass }: Note) {
    host.tell({ kind: 'knock', id, name, pass })
  }

  private admit(guest: Line) {
    if (this.inside.filter(({ note }) => note.role === 'in').length >= GUESTS) {
      guest.tell({ kind: 'full' })
      return guest.end()
    }
    guest.note.role = 'in'
    guest.keep()
    this.enter(guest)
  }

  private enter(line: Line) {
    const others = this.inside.filter(({ note }) => note !== line.note)
    line.tell({ kind: 'in', host: this.host?.note.id ?? null, peers: others.map(({ note }) => note.id) })
    for (const other of others) other.tell({ kind: 'peer', id: line.note.id, host: line.note.role === 'host' })
  }

  left({ id, role }: Note) {
    if ((role !== 'in' && role !== 'host') || this.inside.some(({ note }) => note.id === id)) return
    for (const line of this.inside) line.tell({ kind: 'gone', id })
  }

  async close() {
    await this.store.wipe()
    for (const line of this.lines()) {
      if (line.note.role !== 'host') line.tell({ kind: 'closed' })
      line.end()
    }
  }
}

import * as THREE from 'three'
import type { Ledger } from './ledger.ts'
import { BOLD, FINE, THIN } from './mesh.ts'

export interface Raised {
  body: THREE.Group
  ledger: Ledger
  sharpen: (x: number, z: number) => void
}

export interface Block {
  home: [number, number]
  low: [number, number]
  high: [number, number]
  buildings: number[]
}

type Rest = () => Promise<void>
type Raise = (block: Block, level: number, rest: Rest) => Promise<Raised>
type Send = (body: THREE.Object3D) => Promise<void>
type Change = (ledger: Ledger) => void

interface Standing extends Block {
  parts: (Raised | null)[]
  changes: Map<string, Change>
}

export const away = ({ low, high }: Pick<Block, 'low' | 'high'>, x: number, z: number) => Math.hypot(Math.max(low[0] - x, 0, x - high[0]), Math.max(low[1] - z, 0, z - high[1]))

const REACH = { [BOLD]: Infinity, [THIN]: 380, [FINE]: 180 }
const SPARE = 90
const SLICE = 2

export const wanted = (level: number, gap: number) => gap < REACH[level]
export const kept = (level: number, gap: number) => gap < REACH[level] + SPARE

export class Blocks {
  private standing: Standing[]
  private busy: Promise<void> | null = null
  private raising: { block: Standing; ledger: Ledger } | null = null
  private at: [number, number] = [0, 0]
  private town: THREE.Object3D
  private raise: Raise
  private send: Send
  private turn: Rest

  constructor(blocks: Block[], town: THREE.Object3D, raise: Raise, send: Send, turn: Rest) {
    this.town = town
    this.raise = raise
    this.send = send
    this.turn = turn
    this.standing = blocks.map((block) => ({ ...block, parts: [null, null, null], changes: new Map() }))
  }

  async fill(x: number, z: number, rest: Rest) {
    this.move(x, z)
    for (let due = this.due(); due; due = this.due()) await this.build(due, rest)
  }

  update(x: number, z: number) {
    this.move(x, z)
    if (!this.busy && this.due()) this.busy = this.work().finally(() => (this.busy = null))
  }

  change(building: number, key: string, change: Change) {
    const block = this.standing.find(({ buildings }) => buildings.includes(building))
    if (!block) return
    block.changes.delete(key)
    block.changes.set(key, change)
    for (const part of block.parts) if (part) change(part.ledger)
    if (this.raising?.block === block) change(this.raising.ledger)
  }

  private move(x: number, z: number) {
    this.at = [x, z]
    for (const block of this.standing) {
      const gap = away(block, x, z)
      block.parts.forEach((part, level) => {
        if (part && !kept(level, gap)) this.drop(block, level)
        else part?.sharpen(x, z)
      })
    }
  }

  private due() {
    let [best, least]: [{ block: Standing; level: number } | null, number] = [null, Infinity]
    for (const block of this.standing) {
      const gap = away(block, ...this.at)
      const level = block.parts.findIndex((part, level) => !part && wanted(level, gap))
      if (level < 0 || gap >= least) continue
      ;[best, least] = [{ block, level }, gap]
    }
    return best
  }

  private async work() {
    let since = 0
    const rest = async () => {
      if (performance.now() - since < SLICE) return
      await this.turn()
      since = performance.now()
    }
    for (let due = this.due(); due; due = this.due()) await this.build(due, rest, this.send)
  }

  private async build({ block, level }: { block: Standing; level: number }, rest: Rest, send?: Send) {
    await rest()
    const part = await this.raise(block, level, rest)
    for (const change of block.changes.values()) change(part.ledger)
    this.raising = { block, ledger: part.ledger }
    await send?.(part.body)
    this.raising = null
    part.sharpen(...this.at)
    block.parts[level] = part
    this.town.add(part.body)
  }

  private drop(block: Standing, level: number) {
    const { body } = block.parts[level]!
    block.parts[level] = null
    this.town.remove(body)
    body.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose()
    })
  }
}

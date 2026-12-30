import { roomOf } from './invite'
import { approve, approved, membership } from './membership'
import { Net, type Knock } from './net'
import { settings } from './settings'
import { windows, type Wire } from './wire'

let net: Net | null = null

export function meeting() {
  const mine = membership()
  if (!mine) return null
  return (net ??= new Net(roomOf(mine.helper, mine.code), { hosting: mine.hosting, pass: mine.pass, name: settings.name, approved }))
}

export function answer(knock: Knock, yes: boolean) {
  if (yes) approve(knock.pass)
  net?.answer(knock, yes)
}

export function wire(channel: string, room: string, id?: string): Wire {
  return membership()?.code === room ? meeting()!.channel(channel, id) : windows(`${channel}:${room}`, id)
}

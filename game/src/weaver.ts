import { PATTERNS, type Cloth, type Pattern } from './weave'

const here = self as unknown as { postMessage: (made: Cloth, moved: Transferable[]) => void; onmessage: ((event: MessageEvent<Pattern>) => void) | null }

here.onmessage = ({ data: pattern }) => {
  const made = PATTERNS[pattern]()
  here.postMessage(made, [made.data.buffer])
}

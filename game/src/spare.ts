export const CRAWL = 2

export const spare = ({ stopped, slow, moving }: { stopped: boolean; slow: boolean; moving: boolean }): 0 | 1 | 2 | 3 => (stopped ? 3 : moving ? (slow ? 0 : 1) : slow ? 1 : 2)

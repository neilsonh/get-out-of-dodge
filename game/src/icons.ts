const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`

export const ICONS = {
  guns: 'M2 7h19v4h-9l-1 3H8l-1.5 5H3l1.5-8H2zM11 14c1.6 0 2-1 2-3',
  outdoors: 'M2 20 9 7l4 7 2.5-4L22 20zM9 7v-.01M7 11l2 1.5 2-1.5',
  mart: 'M3 9l1.500-5h15L21 9M4 9v12h16V9M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9 21v-6h6v6',
  army: 'M12 2.500l2.900 6.200 6.800.800-5 4.600 1.300 6.700L12 17.500l-6 3.300 1.300-6.700-5-4.600 6.800-.800z',
  surplus: 'M4 15a8 8 0 0 1 16 0zM2 15h20v2.500H2zM7 17.500c.5 2.500 2.500 3.500 5 3.500s4.500-1 5-3.500',
  used: 'M3 12V4h8l10 10-8 8zM7.500 8h.01',
  sport: `${circle(12, 12, 9)}M3 12h18M12 3v18M5.6 5.6c4 3.6 4 9.200 0 12.800M18.400 5.600c-4 3.600-4 9.200 0 12.800`,
  pawn: `${circle(7, 16, 3.5)}${circle(17, 16, 3.5)}${circle(12, 7, 3.5)}`,
  tools: 'M14 4h-7l-3 3v3h3l1-1.500h6zM10 9l0 12h3V9M14 4h4v4.500h-4',
  furniture: 'M5 11V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4M3 11h2.500v4h13v-4H21v7H3zM6 18v2M18 18v2',
  medicine: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  meals: 'M6 3v18M3 3v5c0 2 1.300 3 3 3s3-1 3-3V3M17 21V3c-2.500 1.500-3.500 5-3.500 10H17',
  coffee: 'M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10.500h2a2.500 2.500 0 0 1 0 5h-2M8 3v3M12 3v3',
  bar: 'M4 4h16l-8 9zM12 13v7M8 20h8M6.500 7h11',
  food: 'M3 4h3l2.500 11h10L21 7H7M9 19.500h.01M17.500 19.500h.01',
  clothes: 'M8 3 2.500 6.500 5 11l2-1v11h10V10l2 1 2.500-4.500L16 3c-1 2-2.400 3-4 3S9 5 8 3z',
  garage: 'M3 21V10l9-7 9 7v11M7 21v-8h10v8M7 17h10',
  stand: 'M7 8h10l-1.500 13h-7zM12 8l3-6M7.600 13h8.800',
  car: `M3 16v-4l2.500-1L8 6h8l2.500 5 2.500 1v4zM5.500 11h13${circle(7.5, 17, 2)}${circle(16.5, 17, 2)}`,
  box: 'M9 9a3 3 0 1 1 4.200 2.700c-.900.500-1.200 1-1.200 2.300M12 17.500h.01M3 3h18v18H3z',
  mend: 'M3 8h18v4H3zM3 15h18v4H3zM7 5v17M17 5v17',
  bat: 'M3 21l2-2M5 19 16 6a2.600 2.600 0 0 1 4 0 2.600 2.600 0 0 1-.300 3.800L6 20z',
  crowbar: 'M4 21 17 7c1.500-1.700 0-4-2-3.500L12.500 5M17 7l3 3',
  knife: 'M3 21l5.500-5.500M7 14l3 3L21 6V3h-3zM6 13l5 5',
  gas: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16zM7 7h4M14 11h2v6a2 2 0 0 0 4 0V8l-3-3',
  battery: 'M3 8h18v12H3zM6 8V5h3v3M15 8V5h3v3M6 14h4M14 14h4M16 12v4',
  keys: `${circle(7.5, 16.5, 4)}M10.500 13.500 20 4M16 8l3 3M13.500 10.500l2 2`,
  engine: 'M12 3v9M6.500 6.500a8 8 0 1 0 11 0',
  frag: `${circle(11, 14.5, 6.5)}M8.500 8.500V5h5v3.500M13.500 5.500h3.500l2.500 5`,
  flash: 'M13 2 5 13.500h6L10 22l9-12h-6.500z',
  boards: 'M3 8h18v4H3zM3 15h18v4H3zM7 5v17M17 5v17',
  reload: 'M20 12a8 8 0 1 1-2.500-5.800M20 3v4.500h-4.500',
  ammo: 'M8 21V10c0-4 2-6 4-8 2 2 4 4 4 8v11zM8 17h8',
  cops: `M12 2l2 2.500 3.500-.500 1 3.500L21 9.500 19.500 13c0 4-3 7-7.500 9-4.500-2-7.500-5-7.500-9L3 9.500l2.500-2 1-3.500 3.500.500z${circle(12, 11.5, 2.5)}`,
  supplies: 'M5 8h14l1 13H4zM8.500 11V7a3.500 3.500 0 0 1 7 0v4',
  play: 'M7 4l13 8-13 8z',
  seen: `M2 12c3-5 6.300-7.500 10-7.500S19 7 22 12c-3 5-6.300 7.500-10 7.500S5 17 2 12z${circle(12, 12, 3)}`,
  hidden: 'M2 12c3-5 6.300-7.500 10-7.500S19 7 22 12c-3 5-6.300 7.500-10 7.500S5 17 2 12zM4 3l16 18',
  searching: `${circle(10, 10, 7)}M15.200 15.200 21 21`,
  way: 'M5 21V3M5 4h13l-3 4 3 4H5',
  got: 'M4 12.500l5.500 5.500L20 6.500',
  tough: 'M12 21C5 16 2.500 12.500 2.500 8.800A4.800 4.800 0 0 1 12 6.700a4.800 4.800 0 0 1 9.500 2.100C21.500 12.500 19 16 12 21zM12 10v6M9 13h6',
  quick: 'M20 12a8 8 0 1 1-2.500-5.800M20 3v4.500h-4.500',
  rapid: 'M4 5l7 7-7 7M12 5l7 7-7 7',
  wind: 'M2 17V8c2 1.500 4 1.500 5.500 0L13 13l7 1.500c1.500.500 2 1.500 2 3.500H2z',
  numb: 'M12 2.500l8 3V12c0 4.500-3 7.500-8 9.500-5-2-8-5-8-9.500V5.500z',
  revive: 'M2 12.500h5l2.500-6 4 12 2.500-6h6',
  instant: `${circle(12, 11, 8)}M9 11h.01M15 11h.01M9 18.500V22h6v-3.500M12 14v1.500`,
  cash: `M2 6h20v12H2z${circle(12, 12, 3)}M5.500 12h.01M18.500 12h.01`,
  double: 'M15.500 7.500C14.500 6 13 5.500 12 5.500c-2 0-3.500 1-3.500 3 0 4 7 2.500 7 6.500 0 2-1.500 3.500-3.500 3.500-1.500 0-3-.500-4-2M12 2.500v19',
  move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  choose: 'M7 9l5-5 5 5M7 15l5 5 5-5',
  next: 'M4 5l8 7-8 7zM13 5l7 7-7 7',
  buy: 'M3 4h3l2.500 11h10L21 7H7M9 19.500h.01M17.500 19.500h.01',
  close: 'M5 5l14 14M19 5L5 19',
} as const

export type Icon = keyof typeof ICONS

const SPACE = 'http://www.w3.org/2000/svg'

export function icon(name: Icon) {
  const svg = document.createElementNS(SPACE, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.classList.add('icon')
  const path = document.createElementNS(SPACE, 'path')
  path.setAttribute('d', ICONS[name])
  svg.append(path)
  return svg
}

export function keycap(text: string) {
  return Object.assign(document.createElement('kbd'), { textContent: text })
}

const drawn = new WeakMap<HTMLElement, string>()

export function fill(target: HTMLElement, label: string, parts: { key?: string; icon?: Icon; text?: string; kind?: string }[][]) {
  const next = JSON.stringify([label, parts])
  if (drawn.get(target) === next) return
  drawn.set(target, next)
  target.setAttribute('role', 'img')
  target.setAttribute('aria-label', label)
  target.replaceChildren(
    ...parts.map((group) => {
      const row = Object.assign(document.createElement('span'), { className: 'mark' })
      for (const { key, icon: name, text, kind } of group) {
        if (kind) row.dataset.kind = kind
        if (key) row.append(keycap(key))
        if (name) row.append(icon(name))
        if (text) row.append(text)
      }
      return row
    }),
  )
}

export function badge(name: Icon) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const pen = canvas.getContext('2d')!
  pen.beginPath()
  pen.arc(64, 64, 60, 0, Math.PI * 2)
  pen.fillStyle = '#14181d'
  pen.fill()
  pen.lineWidth = 5
  pen.strokeStyle = '#f3efe6'
  pen.stroke()
  pen.translate(28, 28)
  pen.scale(3, 3)
  pen.lineWidth = 2
  pen.lineCap = pen.lineJoin = 'round'
  pen.stroke(new Path2D(ICONS[name]))
  return canvas
}

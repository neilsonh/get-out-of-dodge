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
  bleed: 'M12 2.500C8 8 5.500 11.500 5.500 15a6.500 6.500 0 0 0 13 0c0-3.500-2.500-7-6.500-12.500zM9 15.500a3 3 0 0 0 2.500 2.800',
  bandage: 'M4.500 13.500l9-9a4.200 4.200 0 0 1 6 6l-9 9a4.200 4.200 0 0 1-6-6zM9 9l6 6M12 11v.01M11 13h.01M13 13h.01',
  baton: 'M20 3 8 15M4 21l6-6M7 12l5 5',
  burger: 'M3 10c0-4 4-6 9-6s9 2 9 6zM3 13.500h18M4 17h16v1a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 18z',
  fries: 'M5 11h14l-2 10H7zM7 11V5M10.300 11V3M13.700 11V4M17 11V6',
  rings: `${circle(12, 12, 9)}${circle(12, 12, 3.5)}M7 7.500l1 1M16.500 6.500l-.500 1.200M17.500 15l-1.300-.500M8 17l.800-1.200`,
  hotdog: 'M4.500 15.500 15.500 4.500a3 3 0 0 1 4 4l-11 11a3 3 0 0 1-4-4zM8.500 15.500c0-2 1.500-1 1.500-3s2-1 2-3 2-1 2-2.500',
  sandwich: 'M3 10 12 4l9 6zM3 13c2 2 4-1 6 0s4 1.500 6 0 4 0 6 0M3 16.500h18V20H3z',
  soda: 'M5 8h14M6.500 8l1.500 13h8l1.500-13M12 8l1.500-6H17M7.200 13h9.600',
  beer: 'M5 8h11v13H5zM16 11h2.500a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H16M5 8a2.500 2.500 0 0 1 2-4 4 4 0 0 1 7 0 2.500 2.500 0 0 1 2 4M8.500 12v5M12.500 12v5',
  bottle: 'M10 2h4v6c0 2 3 2.500 3 5.500V22H7v-8.500C7 10.500 10 10 10 8zM7 14h10M7 18.500h10',
  packet: 'M5 3h14l-1 3 1 12-1 3H6l-1-3L6 6zM6 6h12M5.200 18h13.600M12 9.500l2.500 2.500-2.500 2.500L9.500 12z',
  candy: `${circle(12, 12, 4.5)}M8 9.500 3 7v10l5-2.500M16 9.500 21 7v10l-5-2.500M10.500 14c0-2 3-2 3-4`,
  chocolate: 'M6 2.500h12v19H6zM6 11h12M12 2.500V11M6 6.800h12M6 11l2 2 2-2 2 2 2-2 2 2 2-2',
  jerky: 'M4 17 15 4l5 4L9 21zM9.500 15.500l4-5M8 12.500l1.500 1.200M14.500 13.500l-1.500-1.200',
  jar: 'M6 3h12v4H6zM7 7c-2 1-2 2.500-2 4v10h14V11c0-1.500 0-3-2-4M5 12h14M5 17.500h14',
  taco: 'M3 18a9 9 0 0 1 18 0zM5 11.500C4 8 7 6 9 7c1-3 5-3 6 0 2-1 5 1 4 4.500M9 15h.01M12.500 13h.01M15.500 15.500h.01',
  burrito: 'M7 11v8a3 3 0 0 0 3 3h4a3 3 0 0 0 3-3v-8M7 11a5 7 0 0 1 10 0zM7 14l10 4M10.500 7.500h.01M13.500 8h.01',
  nachos: 'M12 3 3 19h18zM9.500 13h.01M13.500 15.500h.01M12 9.500h.01',
  pizza: 'M3.500 7c5.500-3.500 11.500-3.500 17 0L12 22zM5 9.700c4.500-2.500 9.500-2.500 14 0M10 13h.01M14 12.500h.01M12 16.500h.01',
  soup: 'M3 11h18a9 9 0 0 1-6 8.500V21H9v-1.500A9 9 0 0 1 3 11zM8.500 8c-1.500-2 1.500-2.500 0-5M12.500 8c-1.500-2 1.500-2.500 0-5M16.500 8c-1.500-2 1.500-2.500 0-5',
  noodles: 'M3 12h18a9 9 0 0 1-6 8v1H9v-1a9 9 0 0 1-6-8zM7 12V5M10 12V4.500M13 12V4M3 6l18-3.500',
  rice: 'M3 12h18a9 9 0 0 1-6 8v1H9v-1a9 9 0 0 1-6-8zM4.500 12a7.500 6.500 0 0 1 15 0M9.500 9h.01M12.500 8h.01M15 9.800h.01',
  sushi: 'M4 9c0-2 3.500-3.500 8-3.500S20 7 20 9v7c0 2-3.500 3.500-8 3.500S4 18 4 16zM4 9c0 2 3.500 3.500 8 3.500S20 11 20 9M10 9h4',
  dumpling: 'M2.500 17c0-6 4-10 9.500-10s9.500 4 9.500 10c-3 2.500-16 2.500-19 0zM8 8.500l1.500 4M12 7v5M16 8.500l-1.500 4',
  egg: `M12 3c4 0 9 3 9 8 0 3-2.500 3-3.500 5.500S14 21 10.500 21 3 18 3 12.500 7 3 12 3z${circle(11.5, 12, 3.5)}`,
  salad: 'M3 12h18a9 9 0 0 1-18 0zM5 12c-1-4 2-6 4.500-4.500C10 4 14 4 14.500 7.500 17 6 20 8 19 12M10 12l-1-2M14.500 12l1-2.500',
  steak: `M4 9c0-4 4-6 8-5.500s9 3 9 8-3 8.500-7 8.500c-3 0-3-2.500-5.500-4S4 13 4 9z${circle(10, 9, 2)}M17.500 11c.500 2.500-1 5-3 5.500`,
  ribs: 'M3 8c6-3 12-3 18 0v8c-6-3-12-3-18 0zM7 6.500V18M12 5.700V19M17 6.500V18',
  chicken: 'M9.500 14.500C6 11 9 3 15 3c4 0 6 2 6 6 0 6-8 9-11.500 5.500zM9.500 14.500 6 18M6 18a2 2 0 1 0-2.500.500A2 2 0 1 0 6 18z',
  skewer: 'M3 21 21 3M6 13.500l4.500 4.500 2-2L8 11.500zM10 9.500l4.500 4.500 2-2L12 7.500zM14 5.500l4.500 4.500 1.500-1.500L15.500 4z',
  fish: 'M2.500 12c3-5 10-7 14.500-1.500L21.500 6v12L17 13.500C12.500 19 5.500 17 2.500 12zM7.500 11h.01M11.500 9c1 2 1 4 0 6',
  shrimp: 'M19 5c-8-3-15 1-15 8 0 5 4 8 9 7l1-4c-3 0-5-1-5-3.500C9 9 13 8 19 9zM15.500 6.500h.01M5 9l4.500 2M4.500 15l5-1M9 20l1.500-4.500M19 5l2.500-2M19 9l2.500 1',
  crab: 'M5 14c0-3 3-5 7-5s7 2 7 5-3 5-7 5-7-2-7-5zM5.500 12C2 10 2 6 4.500 3.500L6 7l2.500-1.500C8 8 7 9.500 7 10M18.500 12C22 10 22 6 19.500 3.500L18 7l-2.500-1.500C16 8 17 9.500 17 10M6 17l-3 3M18 17l3 3M10 13h.01M14 13h.01',
  bread: 'M6 21v-9a4 4 0 0 1 0-8h12a4 4 0 0 1 0 8v9zM10 8l-1 3M14 8l-1 3',
  croissant: 'M2.500 17C2 10 6 5 12 5s10 5 9.500 12c-2 .500-4-.500-5-2.500-1-1.500-2.500-2-4.500-2s-3.500.500-4.500 2c-1 2-3 3-5 2.500zM7 7l2.500 5.500M17 7l-2.500 5.500M3.500 12l4 2.500M20.500 12l-4 2.500',
  pretzel: 'M7 20C3 16 2 11 4 8s7-2 8 2c1-4 6-5 8-2s1 8-3 12M7 20c5-2 8-6 8.500-11M17 20c-5-2-8-6-8.500-11',
  muffin: 'M5 12a3.500 3.500 0 0 1 1-6.500C7.500 2 16.500 2 18 5.500A3.500 3.500 0 0 1 19 12zM6 12l1.500 9h9L18 12M10 12l.500 9M14 12l-.500 9M10 7.500h.01M14 8h.01',
  cake: 'M3 12 17 4c2.500 1 4 4 4 8zM3 12v8h18v-8M3 16h18',
  icecream: 'M7 11l5 11 5-11M6 11a2 2 0 0 1 0-4 6 6 0 0 1 12 0 2 2 0 0 1 0 4zM9 15.500l5-4.500M15 15.500 10 11',
  sundae: `M4 11h16c0 4-3.500 6-7 6.500V21M8 21h8M12 17.500C7.500 17 4 15 4 11M6 11a3.500 3.500 0 0 1 6-3 3.500 3.500 0 0 1 6 3${circle(12, 4.5, 1.7)}`,
  cookie: `${circle(12, 12, 9)}M8.500 9h.01M14 8h.01M16 13.500h.01M11 13h.01M9 16.500h.01M13.500 17h.01`,
  pancakes: 'M4 17.500h16v2a8 2 0 0 1-16 0zM4 13h16v4.500H4zM4 13c0-2 3.500-3.500 8-3.500s8 1.500 8 3.500M10 9.500V6h4.500v5M2 21.500h20',
  apple: 'M12 8c-3-2.500-8-1-8 4.500S8 22 12 20c4 2 8-2 8-7.500S15 5.500 12 8zM12 8c0-3 1-4.500 3.500-5.500',
  melon: 'M2.500 8h19a9.500 9.500 0 0 1-19 0zM6 8a6 6 0 0 0 12 0M9.500 10.500h.01M12.500 11.500h.01M15 10h.01',
  corn: 'M8 13c0-6 1.500-10 4-10s4 4 4 10M12 22c-5 0-7-5-7-10 4 1 7 4 7 10zM12 22c5 0 7-5 7-10-4 1-7 4-7 10M10.500 8h.01M13.500 8h.01M12 11.500h.01M12 5.500h.01',
  dish: 'M3 17a9 9 0 0 1 18 0zM2 20.500h20M12 8V5M10.500 4.500h3M7 14a5.500 5.500 0 0 1 3-2.800',
  kit: 'M3 8h18v12H3zM8.500 8V4.500h7V8M12 11v6M9 14h6',
  pills: `M7 3h10v4H7zM8 7v14h8V7M8 11h8v6H8zM12 12.500v3M10.500 14h3`,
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

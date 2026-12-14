/**
 * Original, locally generated building illustrations.
 * Key format: art:<kind>:<seed>:<phase>  (phase: done | build | frame | plan)
 */
const SKIES = [['#BFD7EA', '#EAF2F8'], ['#FBD9B5', '#FFF2E2'], ['#C9D6F2', '#EEF2FC'], ['#CDE7DD', '#EFF8F4']]
const WALLS = ['#F4EDE1', '#E9EEF3', '#F7E3D2', '#E4EFE6', '#EFE6F0']
const cache = new Map<string, string>()

const rect = (x: number, y: number, w: number, h: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`

function windows(x: number, y: number, cols: number, rows: number, w: number, h: number, gx: number, gy: number, phase: string) {
  let out = ''
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const px = x + c * (w + gx)
      const py = y + r * (h + gy)
      out += rect(px, py, w, h, phase === 'done' ? '#33658A' : '#5B6B7C')
      if (phase === 'done') out += `<path d="M${px + w / 2} ${py}v${h}" stroke="#fff" stroke-width="2"/>`
    }
  return out
}

function building(kind: string, wall: string, phase: string): string {
  if (phase === 'plan') {
    return `<g stroke="#183B56" stroke-width="3" fill="none"><path d="M120 250V130l80-55 80 55v120z"/><path d="M280 250V150h90v100"/><path d="M150 250v-50h40v50M220 160h35v35h-35zM300 175h50v35h-50z"/></g>`
  }
  if (phase === 'frame') {
    let g = ''
    for (let i = 0; i < 6; i++) g += rect(100 + i * 52, 110, 10, 140, '#9AA5B1')
    for (let j = 0; j < 3; j++) g += rect(94, 110 + j * 55, 280, 9, '#7B8794')
    for (let i = 0; i < 6; i++) g += `<path d="M${105 + i * 52} 110v-26" stroke="#C2410C" stroke-width="3"/>`
    return g + rect(100, 220, 100, 30, '#C9764B') + rect(208, 232, 60, 18, '#C9764B')
  }
  let g = ''
  if (kind === 'commercial' || kind === 'apartment') {
    const floors = kind === 'apartment' ? 5 : 4
    const top = 250 - floors * 38
    g += rect(110, top, 260, floors * 38, wall) + rect(104, top - 8, 272, 10, '#183B56')
    g += windows(128, top + 10, 6, floors - 1, 28, 22, 12, 16, phase)
    g += rect(110, 212, 260, 6, '#F97316') + rect(215, 218, 50, 32, '#183B56')
  } else if (kind === 'industrial') {
    g += rect(70, 160, 340, 90, wall)
    for (let i = 0; i < 4; i++) g += `<path d="M${70 + i * 85} 160l85-40v40z" fill="#183B56"/>`
    g += rect(100, 190, 70, 60, '#7B8794') + rect(190, 190, 70, 60, '#7B8794') + windows(285, 180, 3, 1, 28, 24, 10, 0, phase)
  } else if (kind === 'interior') {
    g += rect(80, 80, 320, 170, wall) + rect(80, 215, 320, 35, '#B08968') + rect(110, 110, 100, 75, '#BFD7EA') + rect(245, 160, 120, 50, '#183B56', 'rx="8"')
    g += rect(255, 140, 100, 30, '#2F5878', 'rx="8"') + `<path d="M330 80v30M312 126a18 18 0 0 1 36 0z" stroke="#183B56" stroke-width="3" fill="#F97316"/>`
  } else if (kind === 'villa') {
    g += rect(100, 140, 180, 110, wall) + rect(92, 130, 196, 14, '#183B56') + rect(250, 100, 140, 150, '#fff') + rect(242, 90, 156, 14, '#C2410C')
    g += windows(120, 160, 3, 1, 36, 34, 18, 0, phase) + windows(270, 120, 2, 2, 42, 34, 18, 22, phase) + rect(130, 205, 38, 45, '#6B4A32')
  } else {
    g += `<path d="M95 155l145-80 145 80z" fill="${kind === 'farm' ? '#8C3D2B' : '#C2410C'}"/>` + rect(120, 150, 240, 100, wall)
    g += windows(145, 175, 2, 1, 40, 36, 14, 0, phase) + windows(285, 175, 1, 1, 46, 36, 0, 0, phase) + rect(245, 190, 30, 60, '#6B4A32')
  }
  if (phase === 'build') {
    g += `<g stroke="#B7791F" stroke-width="3" fill="none" opacity=".9">`
    for (let x = 70; x <= 130; x += 30) g += `<path d="M${x} 250V95"/>`
    for (let y = 115; y <= 235; y += 40) g += `<path d="M66 ${y}h68M70 ${y}l30 40"/>`
    g += `</g><path d="M400 250V60h-110M400 60l26 14M320 60v34" stroke="#F97316" stroke-width="5" fill="none"/>` + rect(308, 94, 24, 16, '#183B56')
  }
  return g
}

export function artUrl(key: string): string {
  const hit = cache.get(key)
  if (hit) return hit
  const [, kind = 'house', seedText = '0', phase = 'done'] = key.split(':')
  const seed = Number(seedText) || 0
  const [top, bottom] = SKIES[seed % SKIES.length]
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300" preserveAspectRatio="xMidYMid slice">` +
    `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>` +
    rect(0, 0, 480, 300, 'url(#s)') +
    `<circle cx="${60 + (seed * 47) % 340}" cy="52" r="20" fill="#fff" opacity=".8"/>` +
    building(kind, WALLS[seed % WALLS.length], phase) +
    rect(0, 250, 480, 50, phase === 'done' ? '#8FB07A' : '#C7A27C') +
    rect(0, 250, 480, 5, '#102A43', 'opacity=".25"') +
    (phase === 'done' ? `<circle cx="52" cy="222" r="24" fill="#4F8A5B"/><circle cx="436" cy="228" r="20" fill="#4F8A5B"/>` + rect(49, 236, 6, 16, '#6B4A32') + rect(433, 240, 6, 12, '#6B4A32') : `<path d="M30 250l28-22 28 22z" fill="#B08968"/><path d="M390 250l34-26 34 26z" fill="#9C8570"/>`) +
    `</svg>`
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  cache.set(key, url)
  return url
}

export const artKindFor = (type: string) =>
  type === 'Villa' ? 'villa'
  : ['Commercial Building', 'Shopping Complex', 'Office'].includes(type) ? 'commercial'
  : type === 'Apartment' ? 'apartment'
  : ['Industrial Building', 'Warehouse'].includes(type) ? 'industrial'
  : type === 'Interior Work' ? 'interior'
  : 'house'

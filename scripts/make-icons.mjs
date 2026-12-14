// Renders the BuildOne logo to PNG app icons using an installed Edge/Chrome (no downloads).
import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync } from 'node:fs'

const svg = readFileSync('public/favicon.svg', 'utf8')
const full = svg.replace('rx="14"', 'rx="0"')
const browser = await chromium.launch({ channel: 'msedge' })
const page = await browser.newPage()
const shot = async (markup, size, file, pad = 0, bg = 'transparent') => {
  await page.setViewportSize({ width: size, height: size })
  const inner = size - pad * 2
  await page.setContent(`<body style="margin:0;background:${bg}"><div style="padding:${pad}px;width:${inner}px;height:${inner}px">${markup.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body>`)
  writeFileSync(file, await page.screenshot({ omitBackground: bg === 'transparent' }))
}
await shot(svg, 192, 'public/pwa-192.png')
await shot(svg, 512, 'public/pwa-512.png')
await shot(full, 512, 'public/maskable-512.png', 56, '#102A43')
await shot(full, 180, 'public/apple-touch-icon.png')
await browser.close()
console.log('icons written')

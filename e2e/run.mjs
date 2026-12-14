/**
 * Browser checks against the production build. Run `npm run build` first.
 * Uses an installed Microsoft Edge or Google Chrome (set BROWSER_CHANNEL=chrome to switch).
 *
 *   node e2e/run.mjs            every section
 *   node e2e/run.mjs sweep      only the named sections: sweep, flows, forms, offline, shots
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { flows } from './flows.mjs'
import { forms } from './forms.mjs'

const only = process.argv.slice(2)
const wants = (name) => !only.length || only.includes(name)
const SHOTS = new URL('./screenshots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
mkdirSync(decodeURIComponent(SHOTS), { recursive: true })
const shot = (name) => `${decodeURIComponent(SHOTS)}${name}.png`

const server = await preview({ preview: { port: 4317, strictPort: true }, logLevel: 'error' })
const BASE = 'http://localhost:4317'
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', headless: true })

const problems = []
const results = []
const report = (name, ok, detail = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`)
}

async function open(viewport, context) {
  const ctx = context ?? (await browser.newContext({ viewport, serviceWorkers: 'block', acceptDownloads: true }))
  const page = await ctx.newPage()
  page.on('pageerror', (e) => problems.push(`${page.url()} pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`${page.url()} console: ${m.text().slice(0, 300)}`)
  })
  return page
}

async function signIn(page, name) {
  await page.goto(`${BASE}/login`)
  await page.getByRole('button', { name: new RegExp(name) }).click()
  await page.waitForURL((url) => url.pathname !== '/login', { timeout: 8000 })
  await page.locator('main h1').first().waitFor()
}

/** A full load of the route, so what is measured can only be that screen. */
async function visit(page, path) {
  await page.goto(`${BASE}${path}`)
  await page.waitForFunction(() => {
    const main = document.querySelector('main')
    return main && !main.querySelector('[aria-busy="true"], .animate-pulse') && main.innerText.trim().length > 0
  }, null, { timeout: 10000 })
  await page.waitForTimeout(60)
}

const measure = (page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const overflow = document.documentElement.scrollWidth - width
    const offenders = []
    if (overflow > 1) {
      for (const el of document.querySelectorAll('main *')) {
        const r = el.getBoundingClientRect()
        if (r.right > width + 1 && r.width > 0) offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} "${(el.textContent ?? '').slice(0, 30)}"`)
        if (offenders.length === 3) break
      }
    }
    const shown = (el) => !!el && getComputedStyle(el).display !== 'none'
    const bottom = shown(document.querySelector('nav[aria-label="Primary"]'))
    const side = [...document.querySelectorAll('aside')].filter(shown).length
    const text = document.querySelector('main')?.innerText ?? ''
    const broken = /Something went wrong|Page not found|You do not have access|could not start/.test(text)
    const heading = document.querySelector('main h1, main h2')?.textContent ?? ''
    return { heading, overflow, offenders, navClash: bottom === side > 0, broken, undefinedText: /\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date/.exec(text)?.[0] }
  })

const ENGINEER_TABS = ['overview', 'timeline', 'reports', 'handover', 'stages', 'tasks', 'updates', 'gallery', 'inspections', 'safety', 'issues', 'employees', 'attendance', 'subcontractors', 'materials', 'stock', 'purchases', 'equipment', 'expenses', 'payments', 'budget', 'changes', 'documents', 'approvals']
const ROUTES = {
  'Aravind Kumar': ['', 'calendar', 'notifications', 'assistant', 'buildings', 'buildings/new', 'buildings/prj-1', ...ENGINEER_TABS.map((t) => `buildings/prj-1?tab=${t}`), 'stages', 'tasks', 'daily-reports', 'gallery', 'inspections', 'safety', 'handover', 'customers', 'customers/cus-1', 'employees', 'employees/emp-1', 'attendance', 'payroll', 'leaves', 'subcontractors', 'material-requests', 'inventory', 'suppliers', 'purchase-orders', 'equipment', 'payments', 'expenses', 'accounts', 'budget', 'quotations', 'quotations/new', 'boq', 'change-orders', 'leads', 'approvals', 'documents', 'reports', 'calculators', 'messages', 'complaints', 'site-visits', 'maintenance', 'settings', 'more'].map((r) => `/engineer${r ? `/${r}` : ''}`),
  'Prakash S': ['', 'buildings', 'attendance', 'tasks', 'updates', 'gallery', 'documents', 'materials', 'expenses', 'salary', 'leave', 'issues', 'safety', 'messages', 'notifications', 'calculators', 'assistant', 'profile', 'more'].map((r) => `/employee${r ? `/${r}` : ''}`),
  'Karthikeyan R': ['', 'buildings', 'progress', 'updates', 'gallery', 'payments', 'materials', 'approvals', 'changes', 'complaints', 'visits', 'documents', 'family', 'warranty', 'messages', 'notifications', 'profile', 'more'].map((r) => `/customer${r ? `/${r}` : ''}`),
}

async function sweep(viewport, routesFor = (r) => r) {
  const label = `${viewport.width}x${viewport.height}`
  const issues = []
  let count = 0
  const headings = new Set()
  for (const [name, routes] of Object.entries(ROUTES)) {
    const page = await open(viewport)
    await signIn(page, name)
    for (const route of routesFor(routes)) {
      try {
        await visit(page, route)
        const m = await measure(page)
        if (new URL(page.url()).pathname !== route.split('?')[0]) issues.push(`${route}: redirected to ${new URL(page.url()).pathname}`)
        count++
        headings.add(m.heading)
        if (m.overflow > 1) issues.push(`${route}: scrolls sideways by ${m.overflow}px ${m.offenders.join(' | ')}`)
        if (m.navClash) issues.push(`${route}: expected exactly one of bottom navigation and sidebar`)
        if (m.broken) issues.push(`${route}: error screen shown`)
        if (m.undefinedText) issues.push(`${route}: page text contains ${m.undefinedText}`)
      } catch (error) {
        issues.push(`${route}: ${error.message.split('\n')[0]}`)
      }
    }
    await page.context().close()
  }
  report(`layout sweep ${label} (${count} screens, ${headings.size} distinct headings)`, issues.length === 0, issues.length ? `\n      ${issues.slice(0, 25).join('\n      ')}` : '')
}

if (wants('sweep')) {
  const full = [{ width: 360, height: 800 }, { width: 768, height: 1024 }, { width: 1366, height: 768 }]
  for (const v of full) await sweep(v)
  await sweep({ width: 320, height: 640 })
  // The remaining sizes check the home and the busiest screens of each role.
  const key = (routes) => routes.filter((r) => /^\/(engineer|employee|customer)$|buildings|payments|attendance|payroll|inventory|tasks|progress/.test(r)).slice(0, 8)
  for (const [width, height] of [[375, 812], [390, 844], [412, 915], [430, 932], [480, 900], [600, 960], [820, 1180], [1024, 768], [1280, 720], [1440, 900], [1920, 1080]]) await sweep({ width, height }, key)
}

if (wants('flows')) await flows({ open, signIn, visit, report, shot, BASE })

if (wants('forms')) await forms({ open, signIn, visit, report })

if (wants('offline')) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await open(null, ctx)
  try {
    await signIn(page, 'Aravind Kumar')
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await ctx.setOffline(true)
    await page.goto(`${BASE}/engineer/payments`)
    await page.locator('main h1').first().waitFor()
    report('offline: a cached screen opens without a network', true)
    await visit(page, '/engineer/reports')
    report('offline: a screen not opened before loads from the cache', true)
  } catch (error) {
    report('offline use after first load', false, error.message.split('\n')[0])
  }
  await ctx.close()
}

if (wants('shots')) {
  const plan = [
    ['login', null, '/login'],
    ['eng-home', 'Aravind Kumar', '/engineer'], ['eng-building', 'Aravind Kumar', '/engineer/buildings/prj-1'], ['eng-buildings', 'Aravind Kumar', '/engineer/buildings'], ['eng-payments', 'Aravind Kumar', '/engineer/payments'],
    ['emp-home', 'Prakash S', '/employee'], ['cus-home', 'Karthikeyan R', '/customer'], ['cus-payments', 'Karthikeyan R', '/customer/payments'],
  ]
  for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 768 }]) {
    for (const [name, who, path] of plan) {
      const page = await open(viewport)
      if (who) {
        await signIn(page, who)
        await visit(page, path)
      } else await page.goto(`${BASE}${path}`)
      await page.waitForTimeout(900)
      await page.screenshot({ path: shot(`${name}-${viewport.width}`), fullPage: false })
      await page.context().close()
    }
  }
  console.log(`Screenshots saved to ${decodeURIComponent(SHOTS)}`)
}

await browser.close()
await new Promise((resolve) => server.httpServer.close(resolve))

const unique = [...new Set(problems)]
report('no console or page errors', unique.length === 0, unique.length ? `\n      ${unique.slice(0, 20).join('\n      ')}` : '')
const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
process.exit(failed ? 1 : 0)

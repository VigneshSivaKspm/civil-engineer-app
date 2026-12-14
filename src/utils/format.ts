import { addDays, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns'

let grouping: 'indian' | 'international' = 'indian'
let dateFormat = 'dd MMM yyyy'
export function setFormatPrefs(g: 'indian' | 'international', d: string) {
  grouping = g
  dateFormat = d
}

const safe = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)

export function inr(n: number | undefined | null, compact = false): string {
  const v = safe(n)
  const sign = v < 0 ? '-' : ''
  const a = Math.abs(v)
  if (compact && grouping === 'indian') {
    if (a >= 1e7) return `${sign}₹${trim(a / 1e7)} Cr`
    if (a >= 1e5) return `${sign}₹${trim(a / 1e5)} L`
    if (a >= 1e3) return `${sign}₹${trim(a / 1e3)} K`
  }
  const locale = grouping === 'indian' ? 'en-IN' : 'en-US'
  return `${sign}₹${a.toLocaleString(locale, { maximumFractionDigits: 2 })}`
}
const trim = (n: number) => Number(n.toFixed(2)).toString()

export const num = (n: number) => safe(n).toLocaleString(grouping === 'indian' ? 'en-IN' : 'en-US', { maximumFractionDigits: 3 })
export const pct = (n: number) => `${Math.round(safe(n))}%`

export function fmtDate(d: string | undefined | null): string {
  if (!d) return '—'
  const x = parseISO(d)
  return isValid(x) ? format(x, dateFormat) : '—'
}
export function fmtDateTime(d: string | undefined | null): string {
  if (!d) return '—'
  const x = parseISO(d)
  return isValid(x) ? format(x, `${dateFormat}, h:mm a`) : '—'
}
export const toISODate = (d: Date) => format(d, 'yyyy-MM-dd')
export const today = () => toISODate(new Date())
export const nowISO = () => new Date().toISOString()
export const nowTime = () => format(new Date(), 'HH:mm')
export const daysFromToday = (n: number) => toISODate(addDays(new Date(), n))
export const daysBetween = (from: string, to: string) => {
  const a = parseISO(from)
  const b = parseISO(to)
  return isValid(a) && isValid(b) ? differenceInCalendarDays(b, a) : 0
}
export const monthKey = (d: string) => d.slice(0, 7)
export const fmtMonth = (m: string) => {
  const x = parseISO(`${m}-01`)
  return isValid(x) ? format(x, 'MMM yyyy') : m
}
export const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
export const fileSize = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`)
export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

let counter = 0
export const uid = (prefix = 'id') => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

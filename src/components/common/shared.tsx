import { Link } from 'react-router-dom'
import type { Note } from '@/types'
import { ResponsiveContainer } from 'recharts'
import { type ReactElement, type ReactNode } from 'react'
import { fmtDateTime, inr } from '@/utils/format'
import { useT } from '@/i18n'
import { EmptyState } from '@/components/ui'

export function Timeline({ items }: { items: { at?: string; title: string; detail?: string; to?: string }[] }) {
  if (!items.length) return <EmptyState title="Nothing here yet" />
  return (
    <ol className="relative ml-1.5 space-y-4 border-l border-line pl-5">
      {items.map((it, i) => (
        <li key={i} className="relative">
          <span className="absolute top-1.5 -left-[25.5px] size-2.5 rounded-full bg-accent ring-4 ring-surface" />
          {it.to ? <Link to={it.to} className="text-sm font-semibold hover:text-info">{it.title}</Link> : <p className="text-sm font-semibold break-words">{it.title}</p>}
          {it.detail && <p className="text-sm break-words text-muted">{it.detail}</p>}
          {it.at && <p className="text-xs text-muted">{fmtDateTime(it.at)}</p>}
        </li>
      ))}
    </ol>
  )
}
export const NoteHistory = ({ notes, title = 'History' }: { notes: Note[]; title?: string }) => {
  const t = useT()
  return notes.length ? (
    <div>
      <h3 className="mb-2 text-sm font-bold">{t(title)}</h3>
      <Timeline items={[...notes].reverse().map((n) => ({ at: n.at, title: n.by, detail: n.text }))} />
    </div>
  ) : null
}

export const CHART = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)']
export const axisProps = { tick: { fill: 'var(--muted)', fontSize: 11 }, tickLine: false, axisLine: { stroke: 'var(--line)' } } as const
export const tooltipProps = {
  contentStyle: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 10, fontSize: 12, color: 'var(--ink)' },
  labelStyle: { color: 'var(--ink)', fontWeight: 600 },
  itemStyle: { color: 'var(--ink)' },
  formatter: (v: unknown) => inr(Number(v)),
  cursor: { fill: 'var(--surface2)', opacity: 0.6 },
} as const
export const moneyTick = (v: number) => inr(v, true)

/** Chart with a legend and a text table so values never depend on colour or hover alone. */
export function ChartBox({ children, height = 240, legend, table, empty }: { children: ReactElement; height?: number; legend?: string[]; table: { head: string[]; rows: ReactNode[][] }; empty?: boolean }) {
  const t = useT()
  if (empty) return <EmptyState title="Nothing here yet" />
  return (
    <figure className="m-0 min-w-0">
      {legend && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {legend.map((l, i) => <li key={l} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: CHART[i] }} />{t(l)}</li>)}
        </ul>
      )}
      <div style={{ height }} className="w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height }}>{children}</ResponsiveContainer>
      </div>
      <details className="mt-1">
        <summary className="min-h-8 text-xs font-semibold text-info">{t('View as table')}</summary>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr>{table.head.map((h) => <th key={h} className="border-b border-line py-1 pr-3 text-left font-semibold">{t(h)}</th>)}</tr></thead>
            <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k} className="border-b border-line py-1 pr-3">{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}

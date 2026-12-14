import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, LayoutGrid, List, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { Badge, Button, Card, EmptyState, IconButton, KeyValues, PageHeader, StatusBadge, Tabs } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { useT } from '@/i18n'
import { cn, fmtDate, inr, num } from '@/utils/format'
import { ExportMenu } from './ExportMenu'

export interface Column<R> {
  label: string
  value: (r: R) => string | number
  render?: (r: R) => ReactNode
  kind?: 'money' | 'number' | 'date' | 'status'
  /** kept off the list but present in exports and details */
  detailOnly?: boolean
}
export interface Action<R> {
  label: string
  icon?: ReactNode
  variant?: 'primary' | 'outline' | 'ghost' | 'danger' | 'success' | 'navy'
  show?: (r: R) => boolean
  onClick: (r: R) => void
}
export interface ResourceProps<R extends { id: string; archived?: boolean }> {
  title: string
  rows: R[]
  columns: Column<R>[]
  name: (r: R) => string
  sub?: (r: R) => ReactNode
  status?: (r: R) => string
  lead?: (r: R) => ReactNode
  /** status tabs, in the order to show them */
  tabs?: string[]
  tabOf?: (r: R) => string
  filters?: { label: string; get: (r: R) => string }[]
  dateOf?: (r: R) => string
  add?: { label: string; onClick: () => void }
  actions?: Action<R>[]
  detail?: (r: R) => ReactNode
  onOpen?: (r: R) => void
  linkTo?: (r: R) => string
  /** Custom card; enables the grid / list switch. */
  card?: (r: R) => ReactNode
  header?: ReactNode
  toolbar?: ReactNode
  subtitle?: string
  crumbs?: { label: string; to?: string }[]
  emptyHint?: string
  embedded?: boolean
  pageSize?: number
}

export function cellText<R>(c: Column<R>, r: R): string {
  const v = c.value(r)
  if (c.kind === 'money') return inr(Number(v))
  if (c.kind === 'number') return num(Number(v))
  if (c.kind === 'date') return fmtDate(String(v))
  return String(v ?? '')
}

export function ResourcePage<R extends { id: string; archived?: boolean }>(p: ResourceProps<R>) {
  const t = useT()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [range, setRange] = useState({ from: '', to: '' })
  const [sort, setSort] = useState('')
  const [archived, setArchived] = useState(false)
  const [page, setPage] = useState(0)
  const [showFilters, setShowFilters] = useState(false)
  const [grid, setGrid] = useState(true)
  const tab = params.get('status') ?? 'All'
  const openId = p.embedded ? null : params.get('id')
  const [localId, setLocalId] = useState<string | null>(null)
  const selected = p.rows.find((r) => r.id === (openId ?? localId))
  const size = p.pageSize ?? 12

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value === null) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  const base = p.rows.filter((r) => !!r.archived === archived)
  // The subtitle is searchable too when it is plain text (descriptions, building names).
  const searchText = (r: R) => {
    const sub = p.sub?.(r)
    return [p.name(r), typeof sub === 'string' ? sub : '', ...p.columns.map((c) => cellText(c, r))]
  }
  const tabOf = p.tabOf ?? p.status
  const q = query.trim().toLowerCase()
  let shown = base.filter((r) =>
    (tab === 'All' || !p.tabs || tabOf?.(r) === tab) &&
    (!q || searchText(r).some((s) => s.toLowerCase().includes(q))) &&
    (p.filters ?? []).every((f) => !picked[f.label] || f.get(r) === picked[f.label]) &&
    (!p.dateOf || ((!range.from || p.dateOf(r) >= range.from) && (!range.to || p.dateOf(r) <= range.to))),
  )
  if (sort) {
    const [i, dir] = sort.split(':')
    const col = p.columns[Number(i)]
    shown = [...shown].sort((a, b) => {
      const x = col.value(a)
      const y = col.value(b)
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * (dir === 'desc' ? -1 : 1)
    })
  }
  const pages = Math.max(1, Math.ceil(shown.length / size))
  const current = Math.min(page, pages - 1)
  const slice = shown.slice(current * size, current * size + size)
  const activeFilters = Object.values(picked).filter(Boolean).length + (range.from || range.to ? 1 : 0) + (archived ? 1 : 0)
  const listColumns = p.columns.filter((c) => !c.detailOnly)
  const hasArchived = useMemo(() => p.rows.some((r) => r.archived), [p.rows])

  const open = (r: R) => {
    if (p.linkTo) return navigate(p.linkTo(r))
    p.onOpen?.(r)
    if (p.embedded) setLocalId(r.id)
    else setParam('id', r.id)
  }
  const close = () => {
    setLocalId(null)
    if (openId) setParam('id', null)
  }
  // Deep links (notifications) also count as "opened".
  const onOpen = p.onOpen
  useEffect(() => {
    if (openId && selected) onOpen?.(selected)
  }, [openId, selected, onOpen])

  const exportSpec = () => ({
    title: t(p.title),
    filename: p.title,
    filters: [tab !== 'All' && `Status: ${tab}`, q && `Search: ${query}`, ...Object.entries(picked).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), range.from && `From ${fmtDate(range.from)}`, range.to && `To ${fmtDate(range.to)}`].filter(Boolean).join(', ') || undefined,
    tables: [{ columns: ['Name', ...p.columns.map((c) => c.label)], rows: shown.map((r) => [p.name(r), ...p.columns.map((c) => (c.kind === 'money' || c.kind === 'number' ? Number(c.value(r)) : cellText(c, r)))]) }],
  })

  const cellNode = (c: Column<R>, r: R) => c.render?.(r) ?? (c.kind === 'status' ? <StatusBadge status={String(c.value(r))} /> : cellText(c, r))
  const actionsFor = (r: R) => (p.actions ?? []).filter((a) => a.show?.(r) ?? true)

  return (
    <div className={cn(!p.embedded && 'page-in')}>
      {!p.embedded && (
        <PageHeader title={p.title} subtitle={p.subtitle} crumbs={p.crumbs}
          actions={<>
            <ExportMenu build={exportSpec} />
            {p.add && <Button variant="primary" onClick={p.add.onClick}><Plus size={17} />{t(p.add.label)}</Button>}
          </>} />
      )}
      {p.header}
      {p.tabs && <Tabs className="mb-3" value={tab} onChange={(v) => { setParam('status', v === 'All' ? null : v); setPage(0) }}
        tabs={['All', ...p.tabs].map((id) => ({ id, label: id, count: id === 'All' ? base.length : base.filter((r) => tabOf?.(r) === id).length }))} />}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-40 flex-1">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0) }} placeholder={t('Search')} aria-label={`${t('Search')} ${t(p.title)}`} className="field !pl-9" />
        </div>
        <Button onClick={() => setShowFilters(true)} aria-label={t('Filters')}>
          <SlidersHorizontal size={16} /><span className="max-sm:sr-only">{t('Filters')}</span>
          {activeFilters > 0 && <Badge tone="amber">{activeFilters}</Badge>}
        </Button>
        {p.card && (
          <IconButton label={grid ? 'List view' : 'Grid view'} className="border border-line bg-surface" onClick={() => setGrid(!grid)}>
            {grid ? <List size={18} /> : <LayoutGrid size={18} />}
          </IconButton>
        )}
        {p.toolbar}
        {p.embedded && p.add && <Button variant="primary" onClick={p.add.onClick}><Plus size={17} />{t(p.add.label)}</Button>}
      </div>

      {shown.length === 0 ? (
        <Card>
          <EmptyState title={base.length ? 'No records found' : 'Nothing here yet'} hint={base.length ? 'Try a different search or filter.' : p.emptyHint}
            action={p.add && !base.length ? <Button variant="primary" onClick={p.add.onClick}><Plus size={17} />{t(p.add.label)}</Button> : undefined} />
        </Card>
      ) : p.card && grid ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{slice.map((r) => <li key={r.id} className="min-w-0">{p.card!(r)}</li>)}</ul>
      ) : (
        <>
          <div className={cn('card hidden overflow-x-auto', p.embedded ? 'xl:block' : 'lg:block')}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="px-4 py-3 font-semibold">{t('Name')}</th>
                  {listColumns.map((c) => {
                    const i = p.columns.indexOf(c)
                    return (
                      <th key={c.label} aria-sort={sort === `${i}:asc` ? 'ascending' : sort === `${i}:desc` ? 'descending' : 'none'} className={cn('px-3 py-3 font-semibold', (c.kind === 'money' || c.kind === 'number') && 'text-right')}>
                        <button type="button" onClick={() => setSort(sort === `${i}:asc` ? `${i}:desc` : `${i}:asc`)} className="font-semibold hover:text-ink">
                          {t(c.label)}{sort === `${i}:asc` ? ' ↑' : sort === `${i}:desc` ? ' ↓' : ''}
                        </button>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {slice.map((r) => (
                  <tr key={r.id} className="border-b border-line last:border-0 hover:bg-surface2/60">
                    <td className="max-w-80 px-4 py-2.5">
                      <button type="button" onClick={() => open(r)} className="flex w-full items-center gap-3 text-left">
                        {p.lead?.(r)}
                        <span className="min-w-0">
                          <span className="block font-semibold break-words">{p.name(r)}</span>
                          {p.sub && <span className="block text-xs text-muted">{p.sub(r)}</span>}
                        </span>
                      </button>
                    </td>
                    {listColumns.map((c) => <td key={c.label} className={cn('px-3 py-2.5', (c.kind === 'money' || c.kind === 'number') && 'num text-right whitespace-nowrap', c.kind === 'date' && 'whitespace-nowrap')}>{cellNode(c, r)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className={cn('grid gap-2.5 md:grid-cols-2', p.embedded ? 'xl:hidden' : 'lg:hidden')}>
            {slice.map((r) => (
              <li key={r.id} className="card min-w-0">
                <button type="button" onClick={() => open(r)} className="w-full p-3.5 text-left">
                  <div className="flex items-start gap-3">
                    {p.lead?.(r)}
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold break-words">{p.name(r)}</div>
                      {p.sub && <div className="text-xs text-muted">{p.sub(r)}</div>}
                    </div>
                    {p.status && <StatusBadge status={p.status(r)} />}
                  </div>
                  <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
                    {listColumns.filter((c) => c.kind !== 'status').slice(0, 4).map((c) => (
                      <div key={c.label} className="min-w-0">
                        <dt className="text-[11px] text-muted">{t(c.label)}</dt>
                        <dd className="num text-[13px] font-medium break-words">{cellNode(c, r)}</dd>
                      </div>
                    ))}
                  </dl>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {shown.length > size && (
        <nav aria-label="Pagination" className="mt-3 flex items-center justify-between gap-2 text-sm">
          <span className="num text-muted">{current * size + 1}–{Math.min(shown.length, (current + 1) * size)} / {shown.length}</span>
          <div className="flex items-center gap-1">
            <IconButton label="Previous page" disabled={current === 0} className="border border-line bg-surface disabled:opacity-40" onClick={() => setPage(current - 1)}><ChevronLeft size={18} /></IconButton>
            <span className="num px-2">{current + 1} / {pages}</span>
            <IconButton label="Next page" disabled={current >= pages - 1} className="border border-line bg-surface disabled:opacity-40" onClick={() => setPage(current + 1)}><ChevronRight size={18} /></IconButton>
          </div>
        </nav>
      )}

      {showFilters && (
        <Modal open onClose={() => setShowFilters(false)} title="Filters" variant="sheet"
          footer={<>
            <Button onClick={() => { setPicked({}); setRange({ from: '', to: '' }); setSort(''); setArchived(false); setPage(0) }}>{t('Clear')}</Button>
            <Button variant="primary" onClick={() => setShowFilters(false)}>{t('Show results')} ({shown.length})</Button>
          </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            {(p.filters ?? []).map((f) => (
              <label key={f.label} className="text-[13px] font-semibold">
                {t(f.label)}
                <select className="field mt-1" value={picked[f.label] ?? ''} onChange={(e) => { setPicked({ ...picked, [f.label]: e.target.value }); setPage(0) }}>
                  <option value="">{t('All')}</option>
                  {[...new Set(base.map(f.get))].filter(Boolean).sort().map((v) => <option key={v} value={v}>{t(v)}</option>)}
                </select>
              </label>
            ))}
            <label className="text-[13px] font-semibold">
              {t('Sort')}
              <select className="field mt-1" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="">{t('Newest first')}</option>
                {p.columns.flatMap((c, i) => [<option key={`${i}a`} value={`${i}:asc`}>{t(c.label)} ↑</option>, <option key={`${i}d`} value={`${i}:desc`}>{t(c.label)} ↓</option>])}
              </select>
            </label>
            {p.dateOf && (
              <>
                <label className="text-[13px] font-semibold">{t('From')}<input type="date" className="field mt-1" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
                <label className="text-[13px] font-semibold">{t('To')}<input type="date" className="field mt-1" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
              </>
            )}
            {hasArchived && (
              <label className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" className="size-5 accent-[#c2410c]" checked={archived} onChange={(e) => setArchived(e.target.checked)} />{t('Show archived')}</label>
            )}
          </div>
        </Modal>
      )}

      {selected && (
        <Modal open onClose={close} title={p.name(selected)} variant="drawer"
          footer={actionsFor(selected).length ? actionsFor(selected).map((a) => (
            <Button key={a.label} variant={a.variant ?? 'outline'} onClick={() => a.onClick(selected)}>{a.icon}{t(a.label)}</Button>
          )) : undefined}>
          <div className="space-y-4">
            {p.status && <StatusBadge status={p.status(selected)} />}
            {p.sub && <p className="text-sm text-muted">{p.sub(selected)}</p>}
            <KeyValues items={p.columns.filter((c) => c.kind !== 'status').map((c) => [c.label, cellNode(c, selected)])} />
            {p.detail?.(selected)}
          </div>
        </Modal>
      )}
    </div>
  )
}

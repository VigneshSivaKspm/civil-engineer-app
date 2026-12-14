import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ExportMenu } from '@/components/common/ExportMenu'
import { Button, Card, EmptyState, PageHeader, Tabs } from '@/components/ui'
import { useT } from '@/i18n'
import { describeFilters, formatCell, NO_FILTERS, REPORTS, type FilterKey, type Filters, type ReportDef } from '@/services/reports/builders'
import { fileSlug } from '@/services/reports/export'
import { useScope } from '../scope'
import { customerOptions, employeeOptions, projectOptions, supplierOptions } from '../forms'

const GROUPS: ReportDef['group'][] = ['Project', 'Financial', 'Employee', 'Material']
const PREVIEW_ROWS = 40

export default function ReportsPage() {
  const t = useT()
  const { db } = useScope()
  const [params] = useSearchParams()
  const [group, setGroup] = useState<ReportDef['group']>('Project')
  const [id, setId] = useState('project-summary')
  const [filters, setFilters] = useState<Filters>({ ...NO_FILTERS, building: params.get('building') ?? '' })
  const report = REPORTS.find((r) => r.id === id)!
  // Filters that do not apply to the selected report are ignored.
  const active = { ...NO_FILTERS, ...Object.fromEntries(Object.entries(filters).filter(([k]) => report.filters.includes((k === 'from' || k === 'to' ? 'date' : k) as FilterKey))) } as Filters
  const tables = report.build(db, active)
  const rows = tables.reduce((a, x) => a + x.rows.length, 0)
  const set = (k: keyof Filters, v: string) => setFilters({ ...filters, [k]: v })
  const choose = (next: string) => { setId(next); setFilters({ ...NO_FILTERS, building: filters.building }) }

  const options: Record<string, { value: string; label: string }[]> = {
    building: projectOptions(), customer: customerOptions(), employee: employeeOptions(), supplier: supplierOptions(),
    status: (report.statuses?.(db) ?? []).map((v) => ({ value: v, label: v })), category: (report.categories?.(db) ?? []).map((v) => ({ value: v, label: v })),
  }
  const labels: Record<string, string> = { building: 'Building', customer: 'Customer', employee: 'Employee', supplier: 'Supplier', status: 'Status', category: 'Category' }
  const spec = () => ({ title: report.title, filename: `${fileSlug(report.title)}`, filters: describeFilters(db, active) || undefined, tables, signature: true, demo: report.group === 'Financial' })

  return (
    <div className="page-in">
      <PageHeader title="Reports" subtitle={t('Project, financial, employee and material reports')} actions={<ExportMenu build={spec} variant="primary" />} />
      <Tabs className="mb-3 max-w-xl" value={group} onChange={(g) => { setGroup(g); choose(REPORTS.find((r) => r.group === g)!.id) }} tabs={GROUPS.map((g) => ({ id: g, label: g }))} />
      <Card className="mb-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-[13px] font-semibold sm:col-span-2">{t('Report')}
            <select className="field mt-1" value={id} onChange={(e) => choose(e.target.value)}>{REPORTS.filter((r) => r.group === group).map((r) => <option key={r.id} value={r.id}>{t(r.title)}</option>)}</select>
          </label>
          {report.filters.includes('date') && <>
            <label className="text-[13px] font-semibold">{t('From')}<input type="date" className="field mt-1" value={filters.from} onChange={(e) => set('from', e.target.value)} /></label>
            <label className="text-[13px] font-semibold">{t('To')}<input type="date" className="field mt-1" value={filters.to} onChange={(e) => set('to', e.target.value)} /></label>
          </>}
          {report.filters.filter((k) => k !== 'date').map((k) => (
            <label key={k} className="text-[13px] font-semibold">{t(labels[k])}
              <select className="field mt-1" value={filters[k as keyof Filters]} onChange={(e) => set(k as keyof Filters, e.target.value)}>
                <option value="">{t('All')}</option>
                {options[k].map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
              </select>
            </label>
          ))}
        </div>
        <Button size="sm" variant="ghost" className="mt-2" onClick={() => setFilters(NO_FILTERS)}>{t('Clear')}</Button>
      </Card>
      {rows === 0 ? <Card><EmptyState title="No records found" hint="Try a different search or filter." /></Card> : tables.map((tb, i) => (
        <Card key={i} className="mb-3 !p-0">
          {tb.heading && <h2 className="border-b border-line px-4 py-2.5 font-semibold">{tb.heading}</h2>}
          <div className="max-h-[60dvh] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface"><tr>{tb.columns.map((c) => <th key={c} className="border-b border-line px-3 py-2 text-left text-xs font-semibold whitespace-nowrap text-muted">{t(c)}</th>)}</tr></thead>
              <tbody>{tb.rows.slice(0, PREVIEW_ROWS).map((r, k) => <tr key={k} className="border-b border-line">{r.map((c, n) => <td key={n} className={typeof c === 'number' ? 'num px-3 py-2 text-right whitespace-nowrap' : 'min-w-28 px-3 py-2'}>{formatCell(c, tb.columns[n])}</td>)}</tr>)}</tbody>
              {tb.totals && <tfoot><tr className="bg-surface2 font-bold">{tb.totals.map((c, n) => <td key={n} className={typeof c === 'number' ? 'num px-3 py-2 text-right whitespace-nowrap' : 'px-3 py-2'}>{formatCell(c, tb.columns[n])}</td>)}</tr></tfoot>}
            </table>
          </div>
          {tb.rows.length > PREVIEW_ROWS && <p className="px-4 py-2 text-xs text-muted">{t('Preview shows the first rows. Exports contain all rows.')} ({tb.rows.length})</p>}
        </Card>
      ))}
    </div>
  )
}

import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts'
import { format, subMonths } from 'date-fns'
import type { DB, Project } from '@/types'
import { axisProps, CHART, ChartBox, moneyTick, tooltipProps } from '@/components/common/shared'
import { cashBook, projectFinance, sumBy } from '@/services/finance'
import { inr, pct } from '@/utils/format'

const lastMonths = (n: number) => Array.from({ length: n }, (_, i) => { const d = subMonths(new Date(), n - 1 - i); return { key: format(d, 'yyyy-MM'), label: format(d, 'MMM') } })
const short = (s: string) => (s.length > 16 ? `${s.slice(0, 15)}…` : s)

export function monthlyFlows(db: DB, ids: Set<string>, months = 6) {
  return lastMonths(months).map((m) => ({
    month: m.label,
    Income: sumBy(db.payments.filter((p) => ids.has(p.projectId) && p.status === 'Confirmed' && p.date.startsWith(m.key)), (p) => p.amount),
    Expenses: sumBy(db.expenses.filter((e) => e.status === 'Approved' && !e.archived && (!e.projectId || ids.has(e.projectId)) && e.date.startsWith(m.key)), (e) => e.amount),
  }))
}

export function IncomeExpenseChart({ db, ids }: { db: DB; ids: Set<string> }) {
  const data = monthlyFlows(db, ids)
  return (
    <ChartBox legend={['Income', 'Expenses']} table={{ head: ['Month', 'Income', 'Expenses'], rows: data.map((d) => [d.month, inr(d.Income), inr(d.Expenses)]) }}>
      <BarChart data={data} barGap={2}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey="month" {...axisProps} />
        <YAxis {...axisProps} axisLine={false} tickFormatter={moneyTick} width={56} />
        <Tooltip {...tooltipProps} />
        <Bar dataKey="Income" fill={CHART[0]} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
        <Bar dataKey="Expenses" fill={CHART[1]} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
      </BarChart>
    </ChartBox>
  )
}

export function CollectionChart({ db, ids }: { db: DB; ids: Set<string> }) {
  const data = monthlyFlows(db, ids, 8)
  return (
    <ChartBox table={{ head: ['Month', 'Collection'], rows: data.map((d) => [d.month, inr(d.Income)]) }}>
      <LineChart data={data}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey="month" {...axisProps} />
        <YAxis {...axisProps} axisLine={false} tickFormatter={moneyTick} width={56} />
        <Tooltip {...tooltipProps} />
        <Line type="monotone" dataKey="Income" name="Collection" stroke={CHART[0]} strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
      </LineChart>
    </ChartBox>
  )
}

/** Horizontal bars with the category written on the axis: identity never relies on colour. */
function HBars({ data, series, height, format: fmt = inr }: { data: Record<string, string | number>[]; series: string[]; height?: number; format?: (n: number) => string }) {
  return (
    <ChartBox height={height ?? Math.max(160, data.length * (series.length > 1 ? 46 : 32) + 30)} empty={!data.length} legend={series.length > 1 ? series : undefined}
      table={{ head: ['Name', ...series], rows: data.map((d) => [d.name, ...series.map((s) => fmt(Number(d[s])))]) }}>
      <BarChart data={data} layout="vertical" barGap={2} margin={{ left: 0, right: 8 }}>
        <CartesianGrid horizontal={false} stroke="var(--line)" />
        <XAxis type="number" {...axisProps} tickFormatter={fmt === inr ? moneyTick : (v: number) => fmt(v)} />
        <YAxis type="category" dataKey="name" {...axisProps} width={104} interval={0} tickFormatter={short} />
        <Tooltip {...tooltipProps} formatter={(v: unknown) => fmt(Number(v))} />
        {series.map((s, i) => <Bar key={s} dataKey={s} fill={CHART[i]} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false} />)}
      </BarChart>
    </ChartBox>
  )
}

export function ExpenseCategoryChart({ db, ids }: { db: DB; ids: Set<string> }) {
  const totals = new Map<string, number>()
  for (const e of db.expenses) if (e.status === 'Approved' && !e.archived && (!e.projectId || ids.has(e.projectId))) totals.set(e.category, (totals.get(e.category) ?? 0) + e.amount)
  const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1])
  const data = sorted.slice(0, 6).map(([name, v]) => ({ name, Spent: v }))
  if (sorted.length > 6) data.push({ name: 'Other', Spent: sumBy(sorted.slice(6), (x) => x[1]) })
  return <HBars data={data} series={['Spent']} />
}

const withFinance = (db: DB, projects: Project[]) => projects.filter((p) => !p.archived).map((p) => ({ p, f: projectFinance(db, p) }))

export function BudgetChart({ db, projects }: { db: DB; projects: Project[] }) {
  const data = withFinance(db, projects).filter((x) => x.f.cost > 0).slice(0, 8).map(({ p, f }) => ({ name: p.name, Budget: f.budget, Actual: f.cost }))
  return <HBars data={data} series={['Budget', 'Actual']} />
}
export function UtilisationChart({ db, projects }: { db: DB; projects: Project[] }) {
  const data = withFinance(db, projects).filter((x) => x.f.cost > 0).sort((a, b) => b.f.utilisation - a.f.utilisation).slice(0, 8).map(({ p, f }) => ({ name: p.name, Used: Math.round(f.utilisation) }))
  return <HBars data={data} series={['Used']} format={pct} />
}
export function OutstandingChart({ db, projects }: { db: DB; projects: Project[] }) {
  const data = withFinance(db, projects).filter((x) => x.f.balance > 0 && x.p.status !== 'Upcoming').sort((a, b) => b.f.balance - a.f.balance).slice(0, 8).map(({ p, f }) => ({ name: p.name, Outstanding: f.balance }))
  return <HBars data={data} series={['Outstanding']} />
}
export function ProfitChart({ db, projects }: { db: DB; projects: Project[] }) {
  const data = withFinance(db, projects).sort((a, b) => b.f.grossProfit - a.f.grossProfit).slice(0, 8).map(({ p, f }) => ({ name: p.name, Profit: f.grossProfit }))
  return <HBars data={data} series={['Profit']} />
}
export function CashFlowChart({ db }: { db: DB }) {
  const rows = cashBook(db).rows
  const data = lastMonths(6).map((m) => {
    const month = rows.filter((r) => r.date.startsWith(m.key))
    return { month: m.label, 'Cash in': sumBy(month, (r) => r.inflow), 'Cash out': sumBy(month, (r) => r.outflow) }
  })
  return (
    <ChartBox legend={['Cash in', 'Cash out']} table={{ head: ['Month', 'Cash in', 'Cash out'], rows: data.map((d) => [d.month, inr(d['Cash in']), inr(d['Cash out'])]) }}>
      <BarChart data={data} barGap={2}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey="month" {...axisProps} />
        <YAxis {...axisProps} axisLine={false} tickFormatter={moneyTick} width={56} />
        <Tooltip {...tooltipProps} />
        <Bar dataKey="Cash in" fill={CHART[0]} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
        <Bar dataKey="Cash out" fill={CHART[1]} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
      </BarChart>
    </ChartBox>
  )
}

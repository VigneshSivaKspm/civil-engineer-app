import { useState } from 'react'
import { Plus } from 'lucide-react'
import { ResourcePage } from '@/components/common/ResourcePage'
import { ExportMenu } from '@/components/common/ExportMenu'
import { Button, KeyValues, PageHeader, Section, StatCard, Tabs } from '@/components/ui'
import { openForm } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { cashBook, portfolioFinance, projectFinance, subcontractTotals, sum, sumBy, supplierPayable, payrollOutstanding, type ProjectFinance } from '@/services/finance'
import { fmtDate, fmtMonth, inr, pct, today } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { BudgetChart, CashFlowChart, IncomeExpenseChart, monthlyFlows, OutstandingChart, ProfitChart, UtilisationChart } from './charts'

export function financeRows(f: ProjectFinance, costPerSqft = true): [string, string][] {
  return [
    ['Contract value', inr(f.original)], ['Approved change orders', inr(f.changes)], ['Revised contract value', inr(f.revised)], ['Customer collection', inr(f.received)],
    ['Customer outstanding', inr(f.balance)], ['Customer credit', f.credit ? inr(f.credit) : ''], ['Amount currently due', inr(f.due)], ['Total project expenses', inr(f.expenses)],
    ['Labour accrual (attendance)', inr(f.labour)], ['Cost to date', inr(f.cost)], ['Estimated final cost', inr(f.estimatedCost)], ['Gross profit', inr(f.grossProfit)],
    ['Profit margin', pct(f.margin)], ['Budget', inr(f.budget)], ['Budget utilisation', pct(f.utilisation)], ['Cost per sq.ft', costPerSqft ? inr(Math.round(f.costPerSqft)) : ''],
  ]
}

/** Budget and profit, portfolio-wide or for one building. */
export function BudgetPage({ projectId }: PageProps) {
  const t = useT()
  const { db, projects } = useScope(projectId)
  const list = projectId ? projects.filter((p) => p.id === projectId) : projects
  const rows = list.map((p) => ({ id: p.id, p, f: projectFinance(db, p) }))
  if (projectId) {
    const { p, f } = rows[0]
    const lines: [string, number, number][] = [
      ['Material', p.materialBudget, sumBy(db.expenses.filter((e) => e.projectId === p.id && e.status === 'Approved' && e.category === 'Material Purchases'), (e) => e.amount)],
      ['Labour', p.labourBudget, sum([f.labour, sumBy(db.expenses.filter((e) => e.projectId === p.id && e.status === 'Approved' && ['Labour Wages', 'Subcontractor Payments'].includes(e.category)), (e) => e.amount)])],
      ['Machinery', p.machineryBudget, sumBy(db.expenses.filter((e) => e.projectId === p.id && e.status === 'Approved' && ['Machinery Rental', 'Equipment', 'Fuel'].includes(e.category)), (e) => e.amount)],
    ]
    const other = sum([f.cost, ...lines.map((l) => -l[2])])
    lines.push(['Other', p.otherBudget, other])
    return (
      <div className="space-y-3">
        <Section title="Budget and Profit"><KeyValues cols={3} items={financeRows(f)} /></Section>
        <Section title="Budget vs actual">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted"><th className="py-1">{t('Head')}</th><th className="text-right">{t('Budget')}</th><th className="text-right">{t('Actual')}</th><th className="text-right">{t('Left')}</th></tr></thead>
            <tbody>{lines.map(([name, budget, actual]) => <tr key={name} className="border-t border-line"><td className="py-2">{t(name)}</td><td className="num text-right">{inr(budget, true)}</td><td className="num text-right">{inr(actual, true)}</td><td className={`num text-right font-semibold ${budget - actual < 0 ? 'text-danger' : ''}`}>{inr(budget - actual, true)}</td></tr>)}</tbody>
          </table>
        </Section>
      </div>
    )
  }
  return (
    <div className="page-in space-y-3">
      <PageHeader title="Budget and Profit" />
      <div className="grid gap-3 xl:grid-cols-2">
        <Section title="Project profitability comparison"><ProfitChart db={db} projects={list} /></Section>
        <Section title="Budget vs actual"><BudgetChart db={db} projects={list} /></Section>
        <Section title="Budget utilisation"><UtilisationChart db={db} projects={list} /></Section>
        <Section title="Customer outstanding"><OutstandingChart db={db} projects={list} /></Section>
      </div>
      <ResourcePage<{ id: string; p: (typeof rows)[number]['p']; f: ProjectFinance }>
        embedded
        title="Projects"
        rows={rows}
        name={(r) => r.p.name}
        sub={(r) => r.p.status}
        columns={[
          { label: 'Revised contract', value: (r) => r.f.revised, kind: 'money' },
          { label: 'Cost to date', value: (r) => r.f.cost, kind: 'money' },
          { label: 'Gross profit', value: (r) => r.f.grossProfit, kind: 'money' },
          { label: 'Margin %', value: (r) => Math.round(r.f.margin * 10) / 10, kind: 'number' },
          { label: 'Budget used %', value: (r) => Math.round(r.f.utilisation), kind: 'number' },
        ]}
        detail={(r) => <KeyValues items={financeRows(r.f)} />}
      />
      <p className="text-xs text-muted">{t('Estimated profit = revised contract − estimated final cost. Completed projects use recognised cost.')}</p>
    </div>
  )
}

interface LedgerRow { id: string; date: string; description: string; inflow: number; outflow: number; account: string; balance: number; projectId?: string }

export default function AccountsPage() {
  const t = useT()
  const { db, projects, ids, projectName } = useScope()
  const [tab, setTab] = useState<'summary' | 'ledger' | 'project'>('summary')
  const [project, setProject] = useState(projects[0]?.id ?? '')
  const book = cashBook(db)
  let balance = 0
  const ledger: LedgerRow[] = book.rows.map((r) => ({ ...r, balance: (balance = sum([balance, r.inflow, -r.outflow])) }))
  const portfolio = portfolioFinance(db, projects)
  const employeePayable = sumBy(db.payrolls.filter((p) => p.status === 'Approved'), (p) => payrollOutstanding(db, p))
  const subPayable = sumBy(db.subcontractors, (s) => Math.max(0, subcontractTotals(db, s).outstanding))
  const monthly = monthlyFlows(db, ids, 12)

  const cashEntry = () =>
    openForm({
      title: 'Cash entry',
      fields: [{ name: 'type', label: 'Type', type: 'select', options: ['Opening', 'In', 'Out'], required: true }, { name: 'amount', label: 'Amount (₹)', type: 'money', required: true, min: 1 }, { name: 'date', label: 'Date', type: 'date', required: true }, { name: 'note', label: 'Note', required: true, full: true }],
      initial: { type: 'In', date: today() },
      onSubmit: (v) => { useDb.getState().add('cashEntries', { account: 'Cash', type: v.type as 'In', amount: Number(v.amount), date: String(v.date), note: String(v.note) }) },
    })
  const ledgerTable = (rows: LedgerRow[]) => ({
    columns: ['Date', 'Particulars', 'Account', 'Money in', 'Money out', 'Balance'],
    rows: rows.map((r) => [fmtDate(r.date), r.description, r.account, r.inflow, r.outflow, r.balance]),
    totals: ['Total', '', '', book.inflow, book.outflow, book.balance],
  })
  const projectRows = ledger.filter((r) => r.projectId === project)

  return (
    <div className="page-in">
      <PageHeader title="Accounts" actions={<>
        <ExportMenu build={() => ({ title: 'Transaction ledger', filename: 'transaction-ledger', demo: true, tables: [ledgerTable(ledger)] })} />
        <Button onClick={cashEntry}><Plus size={16} />{t('Cash entry')}</Button>
      </>} />
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="Cash balance" tone="green" value={inr(book.balance, true)} hint="All accounts" />
        <StatCard label="Customer outstanding" tone="amber" value={inr(portfolio.outstanding, true)} />
        <StatCard label="Supplier payable" tone="red" value={inr(supplierPayable(db), true)} />
        <StatCard label="Employee payable" tone="red" value={inr(employeePayable, true)} />
        <StatCard label="Subcontractor payable" value={inr(subPayable, true)} />
        <StatCard label="Total cash outflow" value={inr(book.outflow, true)} />
        <StatCard label="Petty cash" value={inr(book.petty)} />
        <StatCard label="Gross profit (estimated)" tone="green" value={inr(portfolio.profit, true)} />
      </div>
      <Tabs className="mb-3 max-w-lg" value={tab} onChange={setTab} tabs={[{ id: 'summary', label: 'Summary' }, { id: 'ledger', label: 'Transaction ledger' }, { id: 'project', label: 'Project ledger' }]} />
      {tab === 'summary' && (
        <div className="grid gap-3 xl:grid-cols-2">
          <Section title="Cash flow"><CashFlowChart db={db} /></Section>
          <Section title="Income vs expenses"><IncomeExpenseChart db={db} ids={ids} /></Section>
          <Section title="Monthly financial summary" className="xl:col-span-2">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-muted"><th className="py-1">{t('Month')}</th><th className="text-right">{t('Income')}</th><th className="text-right">{t('Expenses')}</th><th className="text-right">{t('Net')}</th></tr></thead>
                <tbody>{monthly.map((m, i) => { const d = new Date(); d.setMonth(d.getMonth() - (11 - i), 1); return <tr key={i} className="border-t border-line"><td className="py-1.5 whitespace-nowrap">{fmtMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)}</td><td className="num text-right">{inr(m.Income, true)}</td><td className="num text-right">{inr(m.Expenses, true)}</td><td className="num text-right font-semibold">{inr(m.Income - m.Expenses, true)}</td></tr> })}</tbody>
              </table>
            </div>
          </Section>
        </div>
      )}
      {tab !== 'summary' && (
        <ResourcePage<LedgerRow>
          embedded
          title="Ledger"
          pageSize={20}
          rows={[...(tab === 'ledger' ? ledger : projectRows)].reverse()}
          header={tab === 'project' ? (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <select className="field !w-auto max-w-full" aria-label={t('Building')} value={project} onChange={(e) => setProject(e.target.value)}>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <span className="text-sm text-muted">{t('Cash in')}: <b className="num">{inr(sumBy(projectRows, (r) => r.inflow))}</b> · {t('Cash out')}: <b className="num">{inr(sumBy(projectRows, (r) => r.outflow))}</b></span>
              <ExportMenu build={() => ({ title: `Project ledger - ${projectName(project)}`, filename: `ledger-${projectName(project)}`, demo: true, tables: [{ columns: ['Date', 'Particulars', 'Money in', 'Money out'], rows: projectRows.map((r) => [fmtDate(r.date), r.description, r.inflow, r.outflow]), totals: ['Total', '', sumBy(projectRows, (r) => r.inflow), sumBy(projectRows, (r) => r.outflow)] }] })} />
            </div>
          ) : undefined}
          name={(r) => r.description}
          sub={(r) => r.account}
          dateOf={(r) => r.date}
          columns={[
            { label: 'Date', value: (r) => r.date, kind: 'date' },
            { label: 'Money in', value: (r) => r.inflow, kind: 'money' },
            { label: 'Money out', value: (r) => r.outflow, kind: 'money' },
            ...(tab === 'ledger' ? [{ label: 'Balance', value: (r: LedgerRow) => r.balance, kind: 'money' as const }] : []),
          ]}
        />
      )}
    </div>
  )
}

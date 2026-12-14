import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowLeftRight, Bell, Building2, CalendarCheck, CheckCircle2, ClipboardList, Clock, Eye, EyeOff, HardHat, Hourglass, Inbox, ListChecks,
  MapPin, PauseCircle, Plus, Receipt, Search, Truck, Users,
} from 'lucide-react'
import { Avatar, Button, Card, IconButton, MoreLink, Section, StatCard } from '@/components/ui'
import { Timeline } from '@/components/common/shared'
import { useT } from '@/i18n'
import { useUI } from '@/store/ui'
import { portfolioFinance, requestBalance, requestStatus, sumBy } from '@/services/finance'
import { siteStock } from '@/services/inventory'
import { fmtDate, inr, num, pct, today } from '@/utils/format'
import { useScope } from '../scope'
import { addExpense, addTask, requestPaymentForm } from '../forms'
import { BudgetChart, CollectionChart, ExpenseCategoryChart, IncomeExpenseChart, OutstandingChart, ProfitChart, UtilisationChart } from '../finance/charts'
import { ProjectCard } from '../projects/ProjectCard'
import { isOpenTask, isOverdue } from '../work/TasksPage'

export const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

function Operation({ icon, title, to, count, children }: { icon: ReactNode; title: string; to: string; count: number; children?: ReactNode }) {
  const t = useT()
  return (
    <div className="card min-w-0 p-3.5">
      <Link to={to} className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface2">{icon}</span>
        <span className="min-w-0 flex-1 text-sm font-semibold">{t(title)}</span>
        <span className="num text-lg font-bold">{count}</span>
      </Link>
      {count > 0 && <ul className="mt-2 space-y-1 border-t border-line pt-2 text-[13px] text-muted">{children}</ul>}
    </div>
  )
}
const Line = ({ left, right }: { left: ReactNode; right?: ReactNode }) => <li className="flex justify-between gap-2"><span className="min-w-0 truncate">{left}</span>{right && <span className="num shrink-0 font-medium text-ink">{right}</span>}</li>

export default function DashboardPage() {
  const t = useT()
  const { db, user, projects, ids, projectName, employeeName, customerName } = useScope()
  const hide = useUI((s) => s.hideMoney)
  const toggle = useUI((s) => s.toggleMoney)
  const f = portfolioFinance(db, projects)
  const expenses = sumBy(db.expenses.filter((e) => e.status === 'Approved' && !e.archived), (e) => e.amount)
  const money = (v: number) => (hide ? '₹ ••••••' : inr(v, true))
  const day = today()

  const present = db.attendance.filter((a) => a.date === day && ['Present', 'Half Day', 'Overtime'].includes(a.status))
  const dueTasks = db.tasks.filter((x) => x.dueDate === day && isOpenTask(x))
  const visits = db.siteVisits.filter((v) => v.date === day && v.status !== 'Cancelled')
  const deliveries = db.purchaseOrders.filter((p) => ['Ordered', 'Partially Received'].includes(p.status) && p.expectedDate <= day)
  const recentExpenses = [...db.expenses].filter((e) => !e.archived).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 3)
  const reminders = db.paymentRequests.filter((r) => ['Overdue', 'Under Verification'].includes(requestStatus(db, r)))
  const low = siteStock(db).filter((s) => ids.has(s.projectId) && s.low)
  const approvals = [
    { label: 'Material requests', n: db.materialRequests.filter((r) => r.status === 'Requested').length, to: '/engineer/material-requests?status=Requested' },
    { label: 'Task reviews', n: db.tasks.filter((x) => x.status === 'Submitted for Review').length, to: '/engineer/tasks?status=Submitted+for+Review' },
    { label: 'Daily reports', n: db.dailyReports.filter((r) => r.status === 'Submitted').length, to: '/engineer/daily-reports?status=Submitted' },
    { label: 'Expenses', n: db.expenses.filter((e) => e.status === 'Pending').length, to: '/engineer/expenses?status=Pending' },
    { label: 'Leave requests', n: db.leaves.filter((l) => l.status === 'Pending').length, to: '/engineer/leaves?status=Pending' },
    { label: 'Payment verification', n: db.payments.filter((p) => p.status === 'Pending Verification').length, to: '/engineer/payments?view=transactions' },
    { label: 'Change requests', n: db.changeOrders.filter((c) => c.status === 'Requested').length, to: '/engineer/change-orders?status=Requested' },
  ].filter((x) => x.n > 0)
  const unread = db.notifications.filter((n) => n.userId === user.id && !n.read).length
  const count = (s: string) => projects.filter((p) => p.status === s).length
  const featured = [...projects].sort((a, b) => Number(b.status === 'Ongoing' || b.status === 'Delayed') - Number(a.status === 'Ongoing' || a.status === 'Delayed')).slice(0, 4)

  return (
    <div className="page-in space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={user.name} size={48} />
          <div className="min-w-0">
            <h1 className="text-xl leading-tight font-bold break-words md:text-2xl">{t(greeting())}, {user.name.split(' ')[0]}</h1>
            <p className="text-sm text-muted">{db.settings.company.name} · {fmtDate(day)}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/engineer/notifications" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-semibold"><Bell size={16} /><span className="num">{unread}</span><span className="max-sm:sr-only">{t('unread')}</span></Link>
          <Button onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))} className="max-md:hidden"><Search size={16} />{t('Search')}</Button>
          <Button onClick={() => addTask()}><ListChecks size={16} />{t('Assign Task')}</Button>
          <Button onClick={() => addExpense()}><Receipt size={16} />{t('Add Expense')}</Button>
          <Button variant="primary" onClick={() => requestPaymentForm()}><Plus size={16} />{t('Request Payment')}</Button>
        </div>
      </div>

      <section aria-label={t('Financial summary')} className="blueprint rounded-2xl p-4 text-white md:p-6">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm text-white/70">{t('Total contract value')}</p>
            <p className="num text-3xl font-extrabold break-words md:text-4xl">{money(f.contract)}</p>
          </div>
          <IconButton label={hide ? 'Show amounts' : 'Hide amounts'} onClick={toggle} className="hover:!bg-white/10">{hide ? <Eye size={20} /> : <EyeOff size={20} />}</IconButton>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
          {([['Received', money(f.received), '/engineer/payments?view=transactions'], ['Outstanding', money(f.outstanding), '/engineer/payments'], ['Total expenses', money(expenses), '/engineer/expenses'], ['Collection', pct(f.collection), '/engineer/accounts']] as const).map(([k, v, to]) => (
            <Link key={k} to={to} className="min-w-0 rounded-xl bg-white/8 p-3 hover:bg-white/14">
              <dt className="text-xs text-white/70">{t(k)}</dt>
              <dd className="num text-lg font-bold break-words md:text-xl">{v}</dd>
            </Link>
          ))}
        </dl>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label={t('Collection')} aria-valuenow={Math.round(f.collection)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, f.collection)}%` }} />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 2xl:grid-cols-6">
        <StatCard label="Total buildings" icon={<Building2 size={16} />} value={projects.length} to="/engineer/buildings" />
        <StatCard label="Ongoing" icon={<Hourglass size={16} />} value={count('Ongoing')} to="/engineer/buildings?status=Ongoing" />
        <StatCard label="Completed" tone="green" icon={<CheckCircle2 size={16} />} value={count('Completed')} to="/engineer/buildings?status=Completed" />
        <StatCard label="Delayed" tone="red" icon={<AlertTriangle size={16} />} value={count('Delayed')} to="/engineer/buildings?status=Delayed" />
        <StatCard label="Upcoming" icon={<Clock size={16} />} value={count('Upcoming')} to="/engineer/buildings?status=Upcoming" />
        <StatCard label="On Hold" tone="amber" icon={<PauseCircle size={16} />} value={count('On Hold')} to="/engineer/buildings?status=On+Hold" />
        <StatCard label="Customers" icon={<Users size={16} />} value={db.customers.filter((c) => !c.archived).length} to="/engineer/customers" />
        <StatCard label="Employees" icon={<HardHat size={16} />} value={db.employees.filter((e) => !e.archived).length} to="/engineer/employees" />
        <StatCard label="Present today" tone="green" icon={<CalendarCheck size={16} />} value={new Set(present.map((a) => a.employeeId)).size} to="/engineer/attendance?status=Present" />
        <StatCard label="Pending tasks" icon={<ListChecks size={16} />} value={db.tasks.filter(isOpenTask).length} hint={`${db.tasks.filter(isOverdue).length} ${t('overdue')}`} to="/engineer/tasks" />
        <StatCard label="Material requests" tone="amber" icon={<Inbox size={16} />} value={db.materialRequests.filter((r) => r.status === 'Requested').length} to="/engineer/material-requests?status=Requested" />
        <StatCard label="Change requests" icon={<ArrowLeftRight size={16} />} value={db.changeOrders.filter((c) => c.status === 'Requested' || c.status === 'Quoted').length} to="/engineer/change-orders" />
      </div>

      <section>
        <div className="mb-2 flex items-center justify-between gap-2"><h2 className="text-lg font-bold">{t('Projects')}</h2><MoreLink to="/engineer/buildings" /></div>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{featured.map((p) => <li key={p.id} className="min-w-0"><ProjectCard project={p} to={`/engineer/buildings/${p.id}`} /></li>)}</ul>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold">{t("Today's operations")}</h2>
        <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-4">
          <Operation icon={<Users size={18} />} title="Present today" to="/engineer/attendance" count={present.length}>
            {present.slice(0, 3).map((a) => <Line key={a.id} left={employeeName(a.employeeId)} right={a.checkIn} />)}
          </Operation>
          <Operation icon={<ListChecks size={18} />} title="Tasks due today" to="/engineer/tasks?due=today" count={dueTasks.length}>
            {dueTasks.slice(0, 3).map((x) => <Line key={x.id} left={x.title} />)}
          </Operation>
          <Operation icon={<MapPin size={18} />} title="Site visits" to="/engineer/site-visits" count={visits.length}>
            {visits.slice(0, 3).map((v) => <Line key={v.id} left={projectName(v.projectId)} right={v.time} />)}
          </Operation>
          <Operation icon={<Truck size={18} />} title="Deliveries expected" to="/engineer/purchase-orders" count={deliveries.length}>
            {deliveries.slice(0, 3).map((p) => <Line key={p.id} left={`${p.number} · ${projectName(p.projectId)}`} right={fmtDate(p.expectedDate)} />)}
          </Operation>
          <Operation icon={<Receipt size={18} />} title="Recent expenses" to="/engineer/expenses" count={recentExpenses.length}>
            {recentExpenses.map((e) => <Line key={e.id} left={e.title} right={money(e.amount)} />)}
          </Operation>
          <Operation icon={<Bell size={18} />} title="Payment reminders" to="/engineer/payments" count={reminders.length}>
            {reminders.slice(0, 3).map((r) => <Line key={r.id} left={customerName(r.customerId)} right={money(requestBalance(db, r))} />)}
          </Operation>
          <Operation icon={<AlertTriangle size={18} />} title="Low stock" to="/engineer/inventory?low=1" count={low.length}>
            {low.slice(0, 3).map((s) => { const m = db.materials.find((x) => x.id === s.materialId)!; return <Line key={`${s.projectId}-${s.materialId}`} left={`${m.name} · ${projectName(s.projectId)}`} right={`${num(s.available)} ${m.unit}`} /> })}
          </Operation>
          <Operation icon={<ClipboardList size={18} />} title="Pending approvals" to={approvals[0]?.to ?? '/engineer/approvals'} count={approvals.reduce((a, x) => a + x.n, 0)}>
            {approvals.map((x) => <li key={x.label}><Link to={x.to} className="flex justify-between gap-2 hover:text-ink"><span>{t(x.label)}</span><b className="num text-ink">{x.n}</b></Link></li>)}
          </Operation>
        </div>
      </section>

      <div className="grid gap-3 xl:grid-cols-2">
        <Section title="Income vs expenses"><IncomeExpenseChart db={db} ids={ids} /></Section>
        <Section title="Monthly collection"><CollectionChart db={db} ids={ids} /></Section>
        <Section title="Budget utilisation"><UtilisationChart db={db} projects={projects} /></Section>
        <Section title="Budget vs actual"><BudgetChart db={db} projects={projects} /></Section>
        <Section title="Expense categories"><ExpenseCategoryChart db={db} ids={ids} /></Section>
        <Section title="Customer outstanding"><OutstandingChart db={db} projects={projects} /></Section>
        <Section title="Estimated profitability"><ProfitChart db={db} projects={projects} /></Section>
        <Card>
          <h2 className="mb-3 font-semibold">{t('Recent activity')}</h2>
          <Timeline items={[...db.activity].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8).map((a) => ({ title: a.action, detail: `${a.detail} · ${a.actor}`, at: a.createdAt, to: a.link }))} />
        </Card>
      </div>
    </div>
  )
}

/** Report definitions for the Reports Centre. Each one is computed from current records. */
import type { DB } from '@/types'
import { fmtDate, fmtMonth, inr } from '@/utils/format'
import { cashBook, payrollNet, payrollOutstanding, payrollPaid, poOutstanding, poPaid, poTotals, projectFinance, requestBalance, requestPaid, requestStatus, sumBy } from '@/services/finance'
import { siteStock } from '@/services/inventory'
import { currentStage, weightedProgress } from '@/services/progress'
import { approvedOvertime, payableDays } from '@/services/attendance'
import { advanceBalance } from '@/services/payroll'
import type { Cell, TableData } from './export'

export type FilterKey = 'date' | 'building' | 'customer' | 'employee' | 'supplier' | 'status' | 'category'
export interface Filters { from: string; to: string; building: string; customer: string; employee: string; supplier: string; status: string; category: string }
export const NO_FILTERS: Filters = { from: '', to: '', building: '', customer: '', employee: '', supplier: '', status: '', category: '' }

export interface ReportDef {
  id: string
  group: 'Project' | 'Financial' | 'Employee' | 'Material'
  title: string
  filters: FilterKey[]
  /** choices for the status / category filters */
  statuses?: (db: DB) => string[]
  categories?: (db: DB) => string[]
  build: (db: DB, f: Filters) => TableData[]
}

const inRange = (date: string, f: Filters) => (!f.from || date >= f.from) && (!f.to || date <= f.to)
const is = (value: string | undefined, wanted: string) => !wanted || value === wanted
const uniq = (list: string[]) => [...new Set(list)].filter(Boolean).sort()
const table = (columns: string[], rows: Cell[][], totals?: Cell[], heading?: string): TableData => ({ columns, rows, totals, heading })
const total = (rows: Cell[][], col: number) => sumBy(rows, (r) => Number(r[col]) || 0)
/** A totals row that adds up the listed columns. */
const totalsRow = (rows: Cell[][], width: number, cols: number[]): Cell[] => Array.from({ length: width }, (_, i) => (i === 0 ? 'Total' : cols.includes(i) ? total(rows, i) : ''))

const projectsFor = (db: DB, f: Filters) => db.projects.filter((p) => !p.archived && is(p.id, f.building) && is(p.customerId, f.customer))
const projectIds = (db: DB, f: Filters) => new Set(projectsFor(db, f).map((p) => p.id))
const P = (db: DB, id?: string) => db.projects.find((p) => p.id === id)?.name ?? 'Office / General'
const C = (db: DB, id?: string) => db.customers.find((c) => c.id === id)?.name ?? '—'
const E = (db: DB, id?: string) => db.employees.find((e) => e.id === id)?.name ?? '—'
const M = (db: DB, id?: string) => db.materials.find((m) => m.id === id)

export const REPORTS: ReportDef[] = [
  {
    id: 'project-summary', group: 'Project', title: 'Project summary', filters: ['building', 'customer', 'status'], statuses: (db) => uniq(db.projects.map((p) => p.status)),
    build: (db, f) => [table(['Building', 'Customer', 'Status', 'Stage', 'Progress %', 'Start', 'Expected completion'], projectsFor(db, f).filter((p) => is(p.status, f.status)).map((p) => {
      const s = db.stages.filter((x) => x.projectId === p.id)
      return [p.name, C(db, p.customerId), p.status, currentStage(s)?.title ?? '', weightedProgress(s), fmtDate(p.startDate), fmtDate(p.endDate)]
    }))],
  },
  {
    id: 'stage-progress', group: 'Project', title: 'Stage progress', filters: ['building', 'status'], statuses: (db) => uniq(db.stages.map((s) => s.status)),
    build: (db, f) => projectsFor(db, f).map((p) => table(['Stage', 'Weight %', 'Completion %', 'Status', 'Planned end'], db.stages.filter((s) => s.projectId === p.id && is(s.status, f.status)).sort((a, b) => a.order - b.order).map((s) => [s.title, s.weight, s.completion, s.status, fmtDate(s.plannedEnd)]), undefined, p.name)),
  },
  {
    id: 'daily-reports', group: 'Project', title: 'Daily, weekly and monthly site reports', filters: ['date', 'building', 'employee', 'status'], statuses: (db) => uniq(db.dailyReports.map((r) => r.status)),
    build: (db, f) => {
      const ids = projectIds(db, f)
      const rows = db.dailyReports.filter((r) => ids.has(r.projectId) && inRange(r.date, f) && is(r.authorId, f.employee) && is(r.status, f.status)).sort((a, b) => b.date.localeCompare(a.date))
      const months = uniq(rows.map((r) => r.date.slice(0, 7)))
      return [
        table(['Month', 'Reports', 'Worker days', 'Expenses'], months.map((m) => { const x = rows.filter((r) => r.date.startsWith(m)); return [fmtMonth(m), x.length, x.reduce((a, r) => a + r.workers, 0), sumBy(x, (r) => r.expenses)] }), undefined, 'Monthly summary'),
        table(['Date', 'Building', 'Author', 'Workers', 'Work completed', 'Status'], rows.map((r) => [fmtDate(r.date), P(db, r.projectId), E(db, r.authorId), r.workers, r.workDone, r.status]), undefined, 'Daily reports'),
      ]
    },
  },
  {
    id: 'tasks', group: 'Project', title: 'Task report', filters: ['date', 'building', 'employee', 'status'], statuses: (db) => uniq(db.tasks.map((t) => t.status)),
    build: (db, f) => { const ids = projectIds(db, f); return [table(['Task', 'Building', 'Assigned to', 'Deadline', 'Priority', 'Status'], db.tasks.filter((t) => ids.has(t.projectId) && inRange(t.dueDate, f) && is(t.assigneeId, f.employee) && is(t.status, f.status)).map((t) => [t.title, P(db, t.projectId), E(db, t.assigneeId), fmtDate(t.dueDate), t.priority, t.status]))] },
  },
  {
    id: 'complaints', group: 'Project', title: 'Complaints', filters: ['building', 'customer', 'status'], statuses: (db) => uniq(db.complaints.map((c) => c.status)),
    build: (db, f) => { const ids = projectIds(db, f); return [table(['Complaint', 'Building', 'Customer', 'Area', 'Status', 'Raised'], db.complaints.filter((c) => ids.has(c.projectId) && is(c.status, f.status)).map((c) => [c.title, P(db, c.projectId), C(db, c.customerId), c.area, c.status, fmtDate(c.createdAt.slice(0, 10))]))] },
  },
  {
    id: 'profitability', group: 'Financial', title: 'Profit and loss by building', filters: ['building', 'customer'],
    build: (db, f) => {
      const rows = projectsFor(db, f).map((p) => { const x = projectFinance(db, p); return [p.name, x.revised, x.received, x.balance, x.cost, x.estimatedCost, x.grossProfit, Math.round(x.margin * 10) / 10] as Cell[] })
      return [table(['Building', 'Revised contract', 'Received', 'Balance', 'Cost to date', 'Est. final cost', 'Gross profit', 'Margin %'], rows, totalsRow(rows, 8, [1, 2, 3, 4, 5, 6]))]
    },
  },
  {
    id: 'customer-payments', group: 'Financial', title: 'Customer payments', filters: ['date', 'building', 'customer', 'status'], statuses: (db) => uniq(db.payments.map((p) => p.status)),
    build: (db, f) => {
      const ids = projectIds(db, f)
      const rows = db.payments.filter((p) => ids.has(p.projectId) && inRange(p.date, f) && is(p.status, f.status)).sort((a, b) => b.date.localeCompare(a.date)).map((p) => [fmtDate(p.date), p.receiptNo ?? '—', C(db, p.customerId), P(db, p.projectId), p.method, p.status, p.amount] as Cell[])
      return [table(['Date', 'Receipt', 'Customer', 'Building', 'Method', 'Status', 'Amount'], rows, ['Confirmed total', '', '', '', '', '', sumBy(rows.filter((r) => r[5] === 'Confirmed'), (r) => Number(r[6]))])]
    },
  },
  {
    id: 'payment-requests', group: 'Financial', title: 'Payment requests and outstanding', filters: ['date', 'building', 'customer', 'status'], statuses: (db) => uniq(db.paymentRequests.map((r) => requestStatus(db, r))),
    build: (db, f) => {
      const ids = projectIds(db, f)
      const rows = db.paymentRequests.filter((r) => ids.has(r.projectId) && inRange(r.dueDate, f) && is(requestStatus(db, r), f.status)).map((r) => [r.number, C(db, r.customerId), P(db, r.projectId), fmtDate(r.dueDate), requestStatus(db, r), r.amount, requestPaid(db, r.id), r.state === 'Cancelled' ? 0 : requestBalance(db, r)] as Cell[])
      return [table(['Number', 'Customer', 'Building', 'Due date', 'Status', 'Amount', 'Paid', 'Balance'], rows, totalsRow(rows, 8, [5, 6, 7]))]
    },
  },
  {
    id: 'expenses', group: 'Financial', title: 'Expenses', filters: ['date', 'building', 'category', 'status'], statuses: (db) => uniq(db.expenses.map((e) => e.status)), categories: (db) => uniq(db.expenses.map((e) => e.category)),
    build: (db, f) => {
      const list = db.expenses.filter((e) => !e.archived && is(e.projectId, f.building) && inRange(e.date, f) && is(e.category, f.category) && is(e.status, f.status)).sort((a, b) => b.date.localeCompare(a.date))
      const rows = list.map((e) => [fmtDate(e.date), e.code, e.title, P(db, e.projectId), e.category, e.status, e.amount] as Cell[])
      return [
        table(['Category', 'Amount'], uniq(list.map((e) => e.category)).map((c) => [c, sumBy(list.filter((e) => e.category === c), (e) => e.amount)]), ['Total', sumBy(list, (e) => e.amount)], 'By category'),
        table(['Date', 'Code', 'Title', 'Building', 'Category', 'Status', 'Amount'], rows, totalsRow(rows, 7, [6]), 'Entries'),
      ]
    },
  },
  {
    id: 'cash-book', group: 'Financial', title: 'Cash book', filters: ['date', 'building'],
    build: (db, f) => {
      const rows = cashBook(db).rows.filter((r) => inRange(r.date, f) && is(r.projectId, f.building)).map((r) => [fmtDate(r.date), r.description, r.account, r.inflow, r.outflow] as Cell[])
      return [table(['Date', 'Description', 'Account', 'Money in', 'Money out'], rows, totalsRow(rows, 5, [3, 4]))]
    },
  },
  {
    id: 'supplier-payables', group: 'Financial', title: 'Supplier payables', filters: ['date', 'supplier', 'building'],
    build: (db, f) => {
      const rows = db.purchaseOrders.filter((po) => is(po.supplierId, f.supplier) && is(po.projectId, f.building) && inRange(po.date, f)).map((po) => [po.number, db.suppliers.find((s) => s.id === po.supplierId)?.company ?? '', P(db, po.projectId), po.status, poTotals(po).total, poPaid(db, po.id), poOutstanding(db, po.id)] as Cell[])
      return [table(['PO', 'Supplier', 'Building', 'Status', 'Order value', 'Paid', 'Outstanding'], rows, totalsRow(rows, 7, [4, 5, 6]))]
    },
  },
  {
    id: 'attendance', group: 'Employee', title: 'Attendance summary', filters: ['date', 'employee', 'building'],
    build: (db, f) => [table(['Employee', 'Designation', 'Present', 'Half day', 'Absent', 'Leave', 'Payable days', 'Overtime h'], db.employees.filter((e) => is(e.id, f.employee)).flatMap((e) => {
      const r = db.attendance.filter((a) => a.employeeId === e.id && inRange(a.date, f) && is(a.projectId, f.building))
      const n = (...s: string[]) => r.filter((x) => s.includes(x.status)).length
      return r.length ? [[e.name, e.designation, n('Present', 'Overtime'), n('Half Day'), n('Absent'), n('Paid Leave', 'Unpaid Leave'), payableDays(r), approvedOvertime(r)] as Cell[]] : []
    }))],
  },
  {
    id: 'salary', group: 'Employee', title: 'Salary report', filters: ['date', 'employee'],
    build: (db, f) => {
      const rows = db.payrolls.filter((p) => is(p.employeeId, f.employee) && inRange(`${p.month}-01`, { ...f, from: f.from ? `${f.from.slice(0, 7)}-01` : '' })).sort((a, b) => b.month.localeCompare(a.month)).map((p) => [fmtMonth(p.month), E(db, p.employeeId), p.status, payrollNet(p), payrollPaid(db, p.id), payrollOutstanding(db, p)] as Cell[])
      return [table(['Month', 'Employee', 'Status', 'Net payable', 'Paid', 'Outstanding'], rows, totalsRow(rows, 6, [3, 4, 5]))]
    },
  },
  {
    id: 'advances', group: 'Employee', title: 'Salary advances', filters: ['date', 'employee'],
    build: (db, f) => [table(['Date', 'Employee', 'Reason', 'Status', 'Amount', 'Yet to recover'], db.advances.filter((a) => is(a.employeeId, f.employee) && inRange(a.date, f)).map((a) => [fmtDate(a.date), E(db, a.employeeId), a.reason, a.status, a.amount, advanceBalance(db, a.id)]))],
  },
  {
    id: 'performance', group: 'Employee', title: 'Employee performance', filters: ['date', 'employee'],
    build: (db, f) => [table(['Employee', 'Tasks', 'Completed', 'Overdue', 'Payable days'], db.employees.filter((e) => !e.archived && is(e.id, f.employee)).map((e) => {
      const tasks = db.tasks.filter((t) => t.assigneeId === e.id && inRange(t.dueDate, f) && t.status !== 'Cancelled')
      return [e.name, tasks.length, tasks.filter((t) => t.status === 'Completed').length, tasks.filter((t) => t.status !== 'Completed' && t.dueDate < new Date().toISOString().slice(0, 10)).length, payableDays(db.attendance.filter((a) => a.employeeId === e.id && inRange(a.date, f)))]
    }))],
  },
  {
    id: 'stock', group: 'Material', title: 'Stock and valuation', filters: ['building', 'category'], categories: (db) => uniq(db.materials.map((m) => m.category)),
    build: (db, f) => {
      const rows = siteStock(db, f.building || undefined).filter((s) => is(M(db, s.materialId)?.category, f.category)).map((s) => [P(db, s.projectId), M(db, s.materialId)?.name ?? '', M(db, s.materialId)?.unit ?? '', s.available, s.minStock, s.low ? 'Low stock' : 'OK', s.value] as Cell[])
      return [table(['Building', 'Material', 'Unit', 'Available', 'Minimum', 'Alert', 'Value'], rows, totalsRow(rows, 7, [6]))]
    },
  },
  {
    id: 'material-requests', group: 'Material', title: 'Material requests', filters: ['date', 'building', 'employee', 'status'], statuses: (db) => uniq(db.materialRequests.map((r) => r.status)),
    build: (db, f) => [table(['Required date', 'Building', 'Material', 'Quantity', 'Unit', 'Requested by', 'Status', 'Estimated cost'], db.materialRequests.filter((r) => is(r.projectId, f.building) && inRange(r.requiredDate, f) && is(r.requestedBy, f.employee) && is(r.status, f.status)).map((r) => [fmtDate(r.requiredDate), P(db, r.projectId), M(db, r.materialId)?.name ?? '', r.qty, r.unit, E(db, r.requestedBy), r.status, r.estimatedCost]))],
  },
  {
    id: 'purchases', group: 'Material', title: 'Purchase orders', filters: ['date', 'building', 'supplier', 'status'], statuses: (db) => uniq(db.purchaseOrders.map((r) => r.status)),
    build: (db, f) => {
      const rows = db.purchaseOrders.filter((po) => is(po.projectId, f.building) && is(po.supplierId, f.supplier) && inRange(po.date, f) && is(po.status, f.status)).map((po) => [po.number, fmtDate(po.date), db.suppliers.find((s) => s.id === po.supplierId)?.company ?? '', P(db, po.projectId), po.items.map((i) => `${i.name} × ${i.qty}`).join(', '), po.status, poTotals(po).total] as Cell[])
      return [table(['PO', 'Date', 'Supplier', 'Building', 'Items', 'Status', 'Total'], rows, totalsRow(rows, 7, [6]))]
    },
  },
  {
    id: 'consumption', group: 'Material', title: 'Material consumption and wastage', filters: ['date', 'building', 'category'], categories: (db) => uniq(db.materials.map((m) => m.category)),
    build: (db, f) => [table(['Date', 'Building', 'Material', 'Movement', 'Quantity', 'Unit', 'Note'], db.stockTx.filter((t) => ['Consumption', 'Wastage', 'Damaged'].includes(t.type) && is(t.projectId, f.building) && inRange(t.date, f) && is(M(db, t.materialId)?.category, f.category)).sort((a, b) => b.date.localeCompare(a.date)).map((t) => [fmtDate(t.date), P(db, t.projectId), M(db, t.materialId)?.name ?? '', t.type, t.qty, M(db, t.materialId)?.unit ?? '', t.note ?? ''] as Cell[]))],
  },
]

/** Human-readable description of the filters in use, printed on the document. */
export function describeFilters(db: DB, f: Filters): string {
  return [
    f.from && `From ${fmtDate(f.from)}`, f.to && `To ${fmtDate(f.to)}`, f.building && `Building: ${P(db, f.building)}`, f.customer && `Customer: ${C(db, f.customer)}`,
    f.employee && `Employee: ${E(db, f.employee)}`, f.supplier && `Supplier: ${db.suppliers.find((s) => s.id === f.supplier)?.company}`, f.status && `Status: ${f.status}`, f.category && `Category: ${f.category}`,
  ].filter(Boolean).join(', ')
}
export const formatCell = (v: Cell, column: string) => (typeof v === 'number' && /amount|value|cost|paid|balance|profit|total|payable|outstanding|received|contract|money|expenses|recover/i.test(column) ? inr(v) : String(v))

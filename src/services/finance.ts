import type { DB, Project, PaymentRequest, PaymentRequestStatus, PurchaseOrder, Subcontractor, Quotation, LineItem, Payroll } from '@/types'
import { today } from '@/utils/format'

/** Safe decimal strategy: every sum is done in integer paise. */
export const toPaise = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100)
export const sum = (values: number[]) => values.reduce((a, v) => a + toPaise(v), 0) / 100
export const sumBy = <T>(items: T[], f: (x: T) => number) => sum(items.map(f))
export const percentOf = (base: number, p: number) => Math.round(toPaise(base) * p / 100) / 100
export const ratio = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0)

const live = <T extends { archived?: boolean }>(a: T[]) => a.filter((x) => !x.archived)

export const approvedChanges = (db: DB, projectId: string) =>
  sumBy(db.changeOrders.filter((c) => c.projectId === projectId && c.status === 'Approved' && !c.archived), (c) => c.amount)

export const revisedContract = (db: DB, p: Project) => sum([p.contractValue, approvedChanges(db, p.id)])

export const confirmedPayments = (db: DB, projectId: string) =>
  sumBy(db.payments.filter((x) => x.projectId === projectId && x.status === 'Confirmed'), (x) => x.amount)

export function requestPaid(db: DB, requestId: string) {
  return sumBy(db.payments.filter((p) => p.requestId === requestId && p.status === 'Confirmed'), (p) => p.amount)
}
export function requestBalance(db: DB, r: PaymentRequest) {
  return Math.max(0, sum([r.amount, -requestPaid(db, r.id)]))
}
export function requestStatus(db: DB, r: PaymentRequest, on = today()): PaymentRequestStatus {
  if (r.state === 'Cancelled') return 'Cancelled'
  if (r.state === 'Draft') return 'Draft'
  if (r.state === 'Disputed') return 'Disputed'
  const paid = requestPaid(db, r.id)
  if (paid >= r.amount) return 'Paid'
  if (db.payments.some((p) => p.requestId === r.id && p.status === 'Pending Verification')) return 'Under Verification'
  if (r.dueDate < on) return 'Overdue'
  if (paid > 0) return 'Partially Paid'
  return r.viewedAt ? 'Viewed' : 'Requested'
}
export const isActiveRequest = (r: PaymentRequest) => r.state === 'Sent' && !r.archived

export function currentlyDue(db: DB, projectIds: string[], on = today()) {
  return sumBy(db.paymentRequests.filter((r) => projectIds.includes(r.projectId) && isActiveRequest(r) && r.dueDate <= on), (r) => requestBalance(db, r))
}

/** Labour cost accrued from approved attendance (salary payments are cash movements, not extra cost). */
export function labourAccrual(db: DB, projectId: string) {
  const emp = new Map(db.employees.map((e) => [e.id, e]))
  let paise = 0
  for (const a of db.attendance) {
    if (a.projectId !== projectId || a.approval !== 'Approved') continue
    const e = emp.get(a.employeeId)
    if (!e) continue
    const daily = dailyRate(e.salaryType, e.salaryAmount, db.settings.work.prorationDays, db.settings.work.hoursPerDay)
    const factor = a.status === 'Half Day' ? 0.5 : a.status === 'Present' || a.status === 'Overtime' ? 1 : 0
    paise += toPaise(daily * factor) + toPaise(a.overtimeHours * e.overtimeRate)
  }
  return paise / 100
}
export function dailyRate(type: string, amount: number, prorationDays: number, hoursPerDay: number) {
  if (type === 'Daily') return amount
  if (type === 'Weekly') return amount / 6
  if (type === 'Monthly') return prorationDays ? amount / prorationDays : 0
  if (type === 'Hourly') return amount * hoursPerDay
  return 0 // contract and quantity wages are entered on the payslip
}

export function projectExpenses(db: DB, projectId: string) {
  return sumBy(db.expenses.filter((e) => e.projectId === projectId && e.status === 'Approved' && !e.archived), (e) => e.amount)
}

export interface ProjectFinance {
  original: number
  changes: number
  revised: number
  received: number
  balance: number
  credit: number
  due: number
  expenses: number
  labour: number
  cost: number
  estimatedCost: number
  grossProfit: number
  margin: number
  budget: number
  utilisation: number
  costPerSqft: number
}

export function projectFinance(db: DB, p: Project): ProjectFinance {
  const changes = approvedChanges(db, p.id)
  const revised = sum([p.contractValue, changes])
  const received = confirmedPayments(db, p.id)
  const expenses = projectExpenses(db, p.id)
  const labour = labourAccrual(db, p.id)
  const cost = sum([expenses, labour])
  const budget = sum([p.materialBudget, p.labourBudget, p.machineryBudget, p.otherBudget])
  // Completed projects use recognised cost; others use the larger of the estimate and cost to date.
  const finalCost = p.status === 'Completed' ? cost : Math.max(p.estimatedCost, cost)
  const grossProfit = sum([revised, -finalCost])
  return {
    original: p.contractValue,
    changes,
    revised,
    received,
    balance: Math.max(0, sum([revised, -received])),
    credit: Math.max(0, sum([received, -revised])),
    due: currentlyDue(db, [p.id]),
    expenses,
    labour,
    cost,
    estimatedCost: finalCost,
    grossProfit,
    margin: ratio(grossProfit, revised),
    budget,
    utilisation: ratio(cost, budget),
    costPerSqft: p.builtUpArea ? cost / p.builtUpArea : 0,
  }
}

export function portfolioFinance(db: DB, projects: Project[]) {
  const all = live(projects).map((p) => projectFinance(db, p))
  const contract = sumBy(all, (f) => f.revised)
  const received = sumBy(all, (f) => f.received)
  return {
    contract,
    received,
    outstanding: sumBy(all, (f) => f.balance),
    cost: sumBy(all, (f) => f.cost),
    profit: sumBy(all, (f) => f.grossProfit),
    due: sumBy(all, (f) => f.due),
    collection: ratio(received, contract),
  }
}

// Purchases
export function poTotals(po: Pick<PurchaseOrder, 'items' | 'discount' | 'delivery'>) {
  const subtotal = sumBy(po.items, (i) => i.qty * i.rate)
  const tax = sumBy(po.items, (i) => percentOf(i.qty * i.rate, i.taxPct))
  return { subtotal, tax, total: Math.max(0, sum([subtotal, tax, po.delivery, -po.discount])) }
}
export const poReceivedQty = (db: DB, poId: string, itemId: string) =>
  sumBy(db.goodsReceipts.filter((g) => g.poId === poId), (g) => sumBy(g.items.filter((i) => i.itemId === itemId), (i) => i.qty))
export const poReceivedValue = (db: DB, poId: string) =>
  sumBy(db.expenses.filter((e) => e.refType === 'grn' && db.goodsReceipts.some((g) => g.id === e.refId && g.poId === poId) && e.status === 'Approved'), (e) => e.amount)
export const poPaid = (db: DB, poId: string) => sumBy(db.supplierPayments.filter((p) => p.poId === poId), (p) => p.amount)
export const poOutstanding = (db: DB, poId: string) => sum([poReceivedValue(db, poId), -poPaid(db, poId)])
export function supplierPayable(db: DB, supplierId?: string) {
  const pos = db.purchaseOrders.filter((po) => !supplierId || po.supplierId === supplierId)
  return sumBy(pos, (po) => Math.max(0, poOutstanding(db, po.id)))
}

// Subcontractors: cost is recorded only when money is paid (expense linked by refId).
export function subcontractTotals(db: DB, s: Subcontractor) {
  const billed = sumBy(s.bills.filter((b) => b.status === 'Approved'), (b) => b.amount)
  const retention = percentOf(billed, s.retentionPct)
  const paid = sumBy(db.expenses.filter((e) => e.refType === 'subcontract' && e.refId === s.id && e.status === 'Approved'), (e) => e.amount)
  return { billed, retention, paid, outstanding: sum([billed, -retention, -paid]) }
}

// Cash
export function cashBook(db: DB) {
  type Row = { id: string; date: string; description: string; inflow: number; outflow: number; account: string; projectId?: string }
  const rows: Row[] = []
  for (const c of db.cashEntries) {
    rows.push({ id: c.id, date: c.date, description: c.note, account: c.account, inflow: c.type === 'Out' ? 0 : c.amount, outflow: c.type === 'Out' ? c.amount : 0 })
  }
  const project = new Map(db.projects.map((p) => [p.id, p.name]))
  for (const p of db.payments.filter((p) => p.status === 'Confirmed')) {
    rows.push({ id: p.id, date: p.date, description: `Receipt ${p.receiptNo ?? ''} · ${project.get(p.projectId) ?? ''}`, account: 'Cash', inflow: p.amount, outflow: 0, projectId: p.projectId })
  }
  for (const e of db.expenses) {
    if (e.status !== 'Approved' || e.archived || e.mode === 'Credit') continue
    if (e.reimbursable && !e.reimbursedAt) continue
    rows.push({ id: e.id, date: e.reimbursable ? e.reimbursedAt! : e.date, description: e.title, account: e.mode === 'Petty Cash' ? 'Petty Cash' : 'Cash', inflow: 0, outflow: e.amount, projectId: e.projectId })
  }
  for (const p of db.supplierPayments) rows.push({ id: p.id, date: p.date, description: `Supplier payment · ${db.suppliers.find((s) => s.id === p.supplierId)?.company ?? ''}`, account: 'Cash', inflow: 0, outflow: p.amount })
  for (const p of db.salaryPayments) rows.push({ id: p.id, date: p.date, description: `Salary · ${db.employees.find((s) => s.id === p.employeeId)?.name ?? ''}`, account: 'Cash', inflow: 0, outflow: p.amount })
  for (const a of db.advances.filter((a) => a.status === 'Paid')) rows.push({ id: a.id, date: a.date, description: `Salary advance · ${db.employees.find((s) => s.id === a.employeeId)?.name ?? ''}`, account: 'Cash', inflow: 0, outflow: a.amount })
  rows.sort((a, b) => a.date.localeCompare(b.date))
  // Money moved into petty cash is a transfer: it leaves the main account.
  for (const c of db.cashEntries.filter((c) => c.account === 'Petty Cash' && c.type === 'In')) {
    rows.push({ id: `${c.id}-out`, date: c.date, description: 'Transfer to petty cash', account: 'Cash', inflow: 0, outflow: c.amount })
  }
  rows.sort((a, b) => a.date.localeCompare(b.date))
  const inflow = sumBy(rows, (r) => r.inflow)
  const outflow = sumBy(rows, (r) => r.outflow)
  const of = (acc: string) => sum(rows.filter((r) => r.account === acc).flatMap((r) => [r.inflow, -r.outflow]))
  return { rows, inflow, outflow, balance: sum([inflow, -outflow]), cash: of('Cash'), petty: of('Petty Cash') }
}

// Estimates
export function quoteTotals(q: Pick<Quotation, 'areaSqft' | 'ratePerSqft' | 'items' | 'discount' | 'taxPct' | 'marginPct'>) {
  const area = sum([q.areaSqft * q.ratePerSqft])
  const lines = lineTotal(q.items)
  const base = sum([area, lines])
  const margin = percentOf(base, q.marginPct)
  const taxable = Math.max(0, sum([base, margin, -q.discount]))
  const tax = percentOf(taxable, q.taxPct)
  return { area, lines, base, margin, tax, total: sum([taxable, tax]) }
}
export const lineTotal = (items: LineItem[]) => sumBy(items, (i) => i.qty * i.rate)

// Payroll money
export const payrollGross = (p: Payroll) => sum([p.baseEarnings, p.overtimeAmount, p.bonus, p.incentive])
export const payrollRecovery = (p: Payroll) => sumBy(p.advanceRecoveries, (r) => r.amount)
export const payrollNet = (p: Payroll) => Math.max(0, sum([payrollGross(p), -payrollRecovery(p), -p.deductions]))
export const payrollPaid = (db: DB, payrollId: string) => sumBy(db.salaryPayments.filter((x) => x.payrollId === payrollId), (x) => x.amount)
export const payrollOutstanding = (db: DB, p: Payroll) => Math.max(0, sum([payrollNet(p), -payrollPaid(db, p.id)]))

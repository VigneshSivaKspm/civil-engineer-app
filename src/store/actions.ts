/**
 * Cross-role workflows. Every mutation that touches more than one record lives here so that all
 * portals stay consistent. Functions that can be refused return an error message (string) or null.
 */
import type { Attendance, CollectionName, Collections, CustomerPayment, DailyReport, FileRef, LineItem, Priority, StockTxType, Task } from '@/types'
import { byId, getDb, useDb } from './db'
import { currentUser, partyOf } from './session'
import { daysBetween, daysFromToday, nowISO, nowTime, today, toISODate, uid } from '@/utils/format'
import { hoursBetween, validateAttendance } from '@/services/attendance'
import { payrollOutstanding, percentOf, poPaid, poReceivedQty, poTotals, quoteTotals, requestBalance, sum, poOutstanding, subcontractTotals } from '@/services/finance'
import { computePayroll } from '@/services/payroll'
import { stockLevel, validateMovement } from '@/services/inventory'
import { weightsValid } from '@/services/progress'
import { DEFAULT_MILESTONES } from '@/data/constants'
import { artKindFor } from '@/data/art'
import { addDays, parseISO } from 'date-fns'

const s = () => useDb.getState()
const me = () => currentUser()
const myName = () => me()?.name ?? 'System'
const myId = () => me()?.id ?? 'user-eng'
const ENGINEER = 'user-eng'

export function notify(userId: string, title: string, body: string, link: string, category = 'General') {
  if (getDb().settings.app.muted.includes(category)) return
  s().add('notifications', { userId, title, body, link, category, read: false }, myId())
}
export function log(action: string, detail: string, link: string, projectId?: string) {
  s().add('activity', { actor: myName(), action, detail, link, projectId }, myId())
}
const note = (text: string) => ({ at: nowISO(), by: myName(), text })
const projectName = (id?: string) => byId(getDb().projects, id)?.name ?? 'General'
const ownerOf = (projectId: string) => byId(getDb().projects, projectId)?.customerId ?? ''

/** Next human-readable number, based on the highest existing one. */
export function nextNumber<K extends CollectionName>(name: K, field: keyof Collections[K], prefix: string, width = 4) {
  const max = getDb()[name].reduce((m, r) => {
    const n = Number(String((r as Collections[K])[field] ?? '').replace(/\D/g, ''))
    return Number.isFinite(n) && n > m ? n : m
  }, 0)
  return `${prefix}-${String(max + 1).padStart(width, '0')}`
}

// ───────────────────────── Tasks ─────────────────────────
export function createTask(data: Omit<Task, 'id' | 'companyId' | 'createdAt' | 'updatedAt' | 'createdBy' | 'status' | 'comments' | 'history'>) {
  const t = s().add('tasks', { ...data, status: 'Assigned', comments: [], history: [note('Task assigned')] }, myId())
  notify(t.assigneeId, 'Task assigned', `${t.title} · ${projectName(t.projectId)}`, '/employee/tasks', 'Tasks')
  log('Task assigned', t.title, '/engineer/tasks', t.projectId)
  return t
}
function moveTask(id: string, status: Task['status'], text: string, extra: Partial<Task> = {}) {
  const t = byId(getDb().tasks, id)
  if (!t) return
  s().update('tasks', id, { ...extra, status, history: [...t.history, note(text)] })
}
export const startTask = (id: string) => moveTask(id, 'In Progress', 'Work started', { pauseReason: '' })
export const pauseTask = (id: string, reason: string) => moveTask(id, 'Blocked', `Paused: ${reason}`, { pauseReason: reason })
export function submitTask(id: string, submissionNote: string, photos: FileRef[] = []) {
  const t = byId(getDb().tasks, id)
  if (!t) return
  moveTask(id, 'Submitted for Review', 'Submitted for review', { submissionNote, attachments: [...t.attachments, ...photos] })
  notify(ENGINEER, 'Task submitted', `${myName()} submitted "${t.title}"`, '/engineer/tasks', 'Tasks')
  log('Task submitted', t.title, '/engineer/tasks', t.projectId)
}
export function reviewTask(id: string, approve: boolean, comment = '') {
  const t = byId(getDb().tasks, id)
  if (!t || t.status !== 'Submitted for Review') return
  moveTask(id, approve ? 'Completed' : 'Rejected', approve ? 'Approved by engineer' : `Returned for correction: ${comment}`, comment ? { comments: [...t.comments, note(comment)] } : {})
  notify(t.assigneeId, approve ? 'Task approved' : 'Correction requested', t.title, '/employee/tasks', 'Tasks')
  if (approve) {
    log('Task completed', t.title, '/engineer/tasks', t.projectId)
    if (t.customerVisible) notify(ownerOf(t.projectId), 'Construction update published', `Completed: ${t.title}`, '/customer/progress', 'Reports')
  }
}
export function addTaskComment(id: string, text: string) {
  const t = byId(getDb().tasks, id)
  if (!t || !text.trim()) return
  s().update('tasks', id, { comments: [...t.comments, note(text.trim())] })
}

// ───────────────────────── Materials & purchases ─────────────────────────
export function createMaterialRequest(data: { projectId: string; requestedBy: string; materialId: string; brand?: string; grade?: string; specification?: string; qty: number; requiredDate: string; purpose: string; priority: Priority; remarks?: string; attachment?: FileRef[]; status?: 'Draft' | 'Requested' }) {
  const m = byId(getDb().materials, data.materialId)!
  const r = s().add('materialRequests', { ...data, unit: m.unit, currentStock: stockLevel(getDb(), data.projectId, m.id).available, estimatedCost: sum([data.qty * m.unitPrice]), status: data.status ?? 'Requested' }, myId())
  if (r.status === 'Requested') {
    notify(ENGINEER, 'Material requested', `${data.qty} ${m.unit} ${m.name} · ${projectName(data.projectId)}`, '/engineer/material-requests', 'Materials')
    log('Material requested', `${data.qty} ${m.unit} ${m.name}`, '/engineer/material-requests', data.projectId)
  }
  return r
}
function requestStatusChange(id: string, patch: Partial<Collections['materialRequests']>, title: string) {
  const r = byId(getDb().materialRequests, id)
  if (!r) return
  s().update('materialRequests', id, patch)
  const m = byId(getDb().materials, r.materialId)
  notify(r.requestedBy, title, `${m?.name} · ${projectName(r.projectId)}`, '/employee/materials', 'Materials')
  log(title, m?.name ?? '', '/engineer/material-requests', r.projectId)
}
export function approveRequest(id: string, approvedQty: number): string | null {
  const r = byId(getDb().materialRequests, id)
  if (!r || r.status !== 'Requested') return 'Only a pending request can be approved'
  if (!(approvedQty > 0)) return 'Enter the approved quantity'
  const m = byId(getDb().materials, r.materialId)
  requestStatusChange(id, { status: 'Approved', approvedQty, estimatedCost: sum([approvedQty * (m?.unitPrice ?? 0)]) }, 'Material approved')
  return null
}
export const rejectRequest = (id: string, rejectReason: string) => requestStatusChange(id, { status: 'Rejected', rejectReason }, 'Material rejected')
export function issueFromStock(id: string): string | null {
  const r = byId(getDb().materialRequests, id)
  if (!r || r.status !== 'Approved') return 'Approve the request first'
  const qty = r.approvedQty ?? r.qty
  const error = recordStock({ projectId: r.projectId, materialId: r.materialId, type: 'Issue', qty, note: 'Issued against material request', refId: r.id })
  if (error) return error
  requestStatusChange(id, { status: 'Issued' }, 'Material issued')
  return null
}

export function createPO(data: { supplierId: string; projectId: string; items: Collections['purchaseOrders']['items']; discount: number; delivery: number; expectedDate: string; requestId?: string; status?: 'Draft' | 'Ordered'; notes?: string }) {
  const po = s().add('purchaseOrders', { ...data, number: nextNumber('purchaseOrders', 'number', 'PO'), date: today(), status: data.status ?? 'Ordered' }, myId())
  if (data.requestId) requestStatusChange(data.requestId, { status: 'Ordered', poId: po.id }, 'Material ordered')
  log('Purchase order created', `${po.number} · ${byId(getDb().suppliers, data.supplierId)?.company}`, '/engineer/purchase-orders', data.projectId)
  return po
}
export function convertRequestToPO(requestId: string, supplierId: string, rate: number, taxPct: number, expectedDate: string): string | null {
  const r = byId(getDb().materialRequests, requestId)
  if (!r || r.status !== 'Approved') return 'Only an approved request can be ordered'
  const m = byId(getDb().materials, r.materialId)!
  createPO({ supplierId, projectId: r.projectId, items: [{ id: uid('poi'), materialId: m.id, name: m.name, unit: m.unit, qty: r.approvedQty ?? r.qty, rate, taxPct }], discount: 0, delivery: 0, expectedDate, requestId })
  return null
}

/** Confirms delivered quantities: stock goes up and the purchase cost is recorded exactly once. */
export function receiveGoods(poId: string, quantities: Record<string, number>, noteText = ''): string | null {
  const db = getDb()
  const po = byId(db.purchaseOrders, poId)
  if (!po || !['Ordered', 'Partially Received'].includes(po.status)) return 'This purchase order is not awaiting delivery'
  const lines = po.items.map((i) => ({ item: i, qty: Number(quantities[i.id] ?? 0) })).filter((l) => l.qty > 0)
  if (!lines.length) return 'Enter at least one received quantity'
  for (const l of lines) {
    const open = l.item.qty - poReceivedQty(db, po.id, l.item.id)
    if (l.qty > open) return `${l.item.name}: only ${open} ${l.item.unit} is still pending`
  }
  const complete = po.items.every((i) => poReceivedQty(db, po.id, i.id) + Number(quantities[i.id] ?? 0) >= i.qty)
  const first = !db.goodsReceipts.some((g) => g.poId === po.id)
  const goods = sum(lines.map((l) => l.qty * l.item.rate))
  const tax = sum(lines.map((l) => percentOf(l.qty * l.item.rate, l.item.taxPct)))
  // Delivery charges are booked with the first receipt, the discount with the last.
  const value = Math.max(0, sum([goods, tax, first ? po.delivery : 0, complete ? -po.discount : 0]))
  const grn = s().add('goodsReceipts', { poId, projectId: po.projectId, date: today(), items: lines.map((l) => ({ itemId: l.item.id, materialId: l.item.materialId, qty: l.qty })), value, note: noteText }, myId())
  s().addMany('stockTx', lines.map((l) => ({ projectId: po.projectId, materialId: l.item.materialId, type: 'Receipt' as const, qty: l.qty, unitPrice: l.item.rate, date: today(), refId: grn.id, note: po.number })), myId())
  s().add('expenses', { code: nextNumber('expenses', 'code', 'EXP'), title: `Goods received - ${po.number}`, projectId: po.projectId, category: 'Material Purchases', amount: value, date: today(), paidBy: myName(), paidTo: byId(db.suppliers, po.supplierId)?.company ?? '', mode: 'Credit', taxAmount: tax, status: 'Approved', refType: 'grn', refId: grn.id }, myId())
  s().update('purchaseOrders', po.id, { status: complete ? 'Received' : 'Partially Received' })
  if (po.requestId) requestStatusChange(po.requestId, { status: complete ? 'Received' : 'Partially Received' }, 'Material received')
  log('Goods received', `${po.number}`, '/engineer/purchase-orders', po.projectId)
  return null
}

export function returnToSupplier(poId: string, itemId: string, qty: number): string | null {
  const db = getDb()
  const po = byId(db.purchaseOrders, poId)
  const item = po?.items.find((i) => i.id === itemId)
  if (!po || !item) return 'Purchase order not found'
  const received = poReceivedQty(db, po.id, itemId)
  if (!(qty > 0) || qty > received) return `Only ${received} ${item.unit} can be returned`
  const error = validateMovement(db, { projectId: po.projectId, materialId: item.materialId, type: 'Supplier Return', qty })
  if (error) return error
  const tax = percentOf(qty * item.rate, item.taxPct)
  const value = -sum([qty * item.rate, tax])
  const grn = s().add('goodsReceipts', { poId, projectId: po.projectId, date: today(), items: [{ itemId, materialId: item.materialId, qty: -qty }], value, note: 'Purchase return' }, myId())
  s().add('stockTx', { projectId: po.projectId, materialId: item.materialId, type: 'Supplier Return', qty, unitPrice: item.rate, date: today(), refId: grn.id, note: `Return · ${po.number}` }, myId())
  s().add('expenses', { code: nextNumber('expenses', 'code', 'EXP'), title: `Purchase return - ${po.number}`, projectId: po.projectId, category: 'Material Purchases', amount: value, date: today(), paidBy: myName(), paidTo: byId(db.suppliers, po.supplierId)?.company ?? '', mode: 'Credit', taxAmount: -tax, status: 'Approved', refType: 'grn', refId: grn.id }, myId())
  s().update('purchaseOrders', po.id, { status: 'Partially Received' })
  return null
}

export function paySupplier(poId: string, amount: number, mode: string, reference = ''): string | null {
  const db = getDb()
  const po = byId(db.purchaseOrders, poId)
  if (!po) return 'Purchase order not found'
  const limit = Math.max(poOutstanding(db, poId), po.status === 'Ordered' ? sum([poTotals(po).total, -poPaid(db, poId)]) : 0)
  if (!(amount > 0) || amount > limit) return `Amount must be between 1 and ${limit}`
  s().add('supplierPayments', { supplierId: po.supplierId, poId, date: today(), amount, mode, reference }, myId())
  log('Supplier paid', po.number, '/engineer/purchase-orders', po.projectId)
  return null
}

export function recordStock(m: { projectId: string; materialId: string; type: StockTxType; qty: number; note?: string; unitPrice?: number; refId?: string; toProjectId?: string }): string | null {
  const error = validateMovement(getDb(), m)
  if (error) return error
  const { toProjectId, ...tx } = m
  if (m.type === 'Transfer Out') {
    if (!toProjectId || toProjectId === m.projectId) return 'Choose a different destination site'
    const transfer = uid('trf')
    const price = stockLevel(getDb(), m.projectId, m.materialId).unitPrice
    s().addMany('stockTx', [
      { ...tx, unitPrice: price, date: today(), refId: transfer },
      { ...tx, projectId: toProjectId, type: 'Transfer In' as const, unitPrice: price, date: today(), refId: transfer },
    ], myId())
  } else s().add('stockTx', { ...tx, unitPrice: m.unitPrice ?? 0, date: today() }, myId())
  log('Stock updated', `${m.type}: ${m.qty} ${byId(getDb().materials, m.materialId)?.name}`, '/engineer/inventory', m.projectId)
  return null
}

// ───────────────────────── Customer payments ─────────────────────────
export function createPaymentRequest(data: { projectId: string; purpose: string; amount: number; dueDate: string; milestoneId?: string; state?: 'Draft' | 'Sent'; attachments?: FileRef[] }): string | null {
  const db = getDb()
  if (!(data.amount > 0)) return 'Enter an amount'
  if (data.milestoneId && db.paymentRequests.some((r) => r.milestoneId === data.milestoneId && r.state !== 'Cancelled')) return 'A payment request already exists for this milestone'
  const r = s().add('paymentRequests', { ...data, number: nextNumber('paymentRequests', 'number', 'REQ'), customerId: ownerOf(data.projectId), state: data.state ?? 'Sent', clarifications: [] }, myId())
  if (r.state === 'Sent') sendRequestNotice(r.id)
  return null
}
export function sendRequestNotice(id: string) {
  const r = byId(getDb().paymentRequests, id)
  if (!r) return
  s().update('paymentRequests', id, { state: 'Sent' })
  notify(r.customerId, 'Payment requested', `${r.purpose} · ₹${r.amount.toLocaleString('en-IN')}`, '/customer/payments', 'Finance')
  log('Payment requested', `${r.number} · ${r.purpose}`, '/engineer/payments', r.projectId)
}
export function markRequestViewed(id: string) {
  const r = byId(getDb().paymentRequests, id)
  if (r && !r.viewedAt) s().update('paymentRequests', id, { viewedAt: nowISO() })
}
export function raiseClarification(id: string, text: string, dispute = false) {
  const r = byId(getDb().paymentRequests, id)
  if (!r || !text.trim()) return
  const byCustomer = me()?.role === 'customer'
  s().update('paymentRequests', id, { clarifications: [...r.clarifications, note(text)], state: dispute ? 'Disputed' : byCustomer ? r.state : 'Sent' })
  notify(byCustomer ? ENGINEER : r.customerId, byCustomer ? 'Payment clarification' : 'Payment reply', text, byCustomer ? '/engineer/payments' : '/customer/payments', 'Finance')
}

const isDuplicatePayment = (txnId: string, method: string, reference?: string) =>
  getDb().payments.some((p) => p.txnId === txnId || (!!reference?.trim() && p.method === method && p.reference?.trim().toLowerCase() === reference.trim().toLowerCase() && p.status !== 'Rejected' && p.status !== 'Reversed'))

interface PaymentInput { projectId: string; requestId?: string; amount: number; method: string; reference?: string; date?: string; proof?: FileRef[]; txnId?: string }

function addPayment(input: PaymentInput, status: CustomerPayment['status']): string | null {
  const db = getDb()
  const txnId = input.txnId ?? `TXN${Date.now()}${Math.floor(Math.random() * 1000)}`
  if (!(input.amount > 0)) return 'Enter an amount'
  if (isDuplicatePayment(txnId, input.method, input.reference)) return 'A payment with this transaction reference already exists'
  const r = byId(db.paymentRequests, input.requestId)
  if (r && r.projectId !== input.projectId) return 'The request belongs to another building'
  if (r && input.amount > requestBalance(db, r)) return 'Amount is more than the balance on this request'
  s().add('payments', { ...input, txnId, date: input.date ?? today(), customerId: ownerOf(input.projectId), status, receiptNo: status === 'Confirmed' ? nextNumber('payments', 'receiptNo', 'RCT') : undefined }, myId())
  return null
}
/** Customer side: a simulated payment that stays unverified until the engineer confirms it. */
export function submitPayment(input: PaymentInput): string | null {
  const error = addPayment(input, 'Pending Verification')
  if (!error) {
    notify(ENGINEER, 'Payment submitted', `${myName()} submitted ₹${input.amount.toLocaleString('en-IN')} for verification`, '/engineer/payments', 'Finance')
    log('Payment submitted', projectName(input.projectId), '/engineer/payments', input.projectId)
  }
  return error
}
export function recordPayment(input: PaymentInput): string | null {
  const error = addPayment(input, 'Confirmed')
  if (!error) {
    notify(ownerOf(input.projectId), 'Payment received', `₹${input.amount.toLocaleString('en-IN')} recorded. Your receipt is ready.`, '/customer/payments', 'Finance')
    log('Payment received', `₹${input.amount.toLocaleString('en-IN')} · ${projectName(input.projectId)}`, '/engineer/payments', input.projectId)
  }
  return error
}
export function verifyPayment(id: string, confirm: boolean): string | null {
  const p = byId(getDb().payments, id)
  if (!p || p.status !== 'Pending Verification') return 'This payment has already been processed'
  s().update('payments', id, confirm ? { status: 'Confirmed', receiptNo: nextNumber('payments', 'receiptNo', 'RCT') } : { status: 'Rejected' })
  notify(p.customerId, confirm ? 'Payment verified' : 'Payment not verified', `₹${p.amount.toLocaleString('en-IN')} · ${projectName(p.projectId)}`, '/customer/payments', 'Finance')
  log(confirm ? 'Payment verified' : 'Payment rejected', projectName(p.projectId), '/engineer/payments', p.projectId)
  return null
}
export function reversePayment(id: string, reason: string): string | null {
  const p = byId(getDb().payments, id)
  if (!p || p.status !== 'Confirmed') return 'Only a confirmed payment can be reversed'
  if (!reason.trim()) return 'Give a reason for the reversal'
  s().update('payments', id, { status: 'Reversed', reversedAt: nowISO(), reverseReason: reason })
  notify(p.customerId, 'Payment reversed', `${p.receiptNo} · ${reason}`, '/customer/payments', 'Finance')
  log('Payment reversed', `${p.receiptNo} · ${reason}`, '/engineer/payments', p.projectId)
  return null
}

// ───────────────────────── Expenses ─────────────────────────
export function decideExpense(id: string, approve: boolean) {
  const e = byId(getDb().expenses, id)
  if (!e || (e.status !== 'Pending' && e.status !== 'Draft')) return
  s().update('expenses', id, { status: approve ? 'Approved' : 'Rejected' })
  if (e.submittedBy) notify(e.submittedBy, approve ? 'Expense approved' : 'Expense rejected', e.title, '/employee/expenses', 'Finance')
  log(approve ? 'Expense approved' : 'Expense rejected', e.title, '/engineer/expenses', e.projectId)
}
export function reimburseExpense(id: string) {
  const e = byId(getDb().expenses, id)
  if (!e || !e.reimbursable || e.reimbursedAt || e.status !== 'Approved') return
  s().update('expenses', id, { reimbursedAt: today() })
  if (e.submittedBy) notify(e.submittedBy, 'Reimbursement paid', e.title, '/employee/expenses', 'Finance')
}
export function paySubcontractor(id: string, amount: number, mode: string): string | null {
  const sub = byId(getDb().subcontractors, id)
  if (!sub) return 'Subcontractor not found'
  const t = subcontractTotals(getDb(), sub)
  const limit = Math.max(t.outstanding, sum([sub.contractValue, -t.paid]))
  if (!(amount > 0) || amount > limit) return `Amount must be between 1 and ${limit}`
  s().add('expenses', { code: nextNumber('expenses', 'code', 'EXP'), title: `Subcontract payment - ${sub.name}`, projectId: sub.projectId, category: 'Subcontractor Payments', amount, date: today(), paidBy: myName(), paidTo: sub.name, mode, taxAmount: 0, status: 'Approved', refType: 'subcontract', refId: sub.id }, myId())
  return null
}

// ───────────────────────── Change orders & approvals ─────────────────────────
export function requestChange(data: { projectId: string; description: string; images?: FileRef[]; customerComments?: string }) {
  const byCustomer = me()?.role === 'customer'
  const c = s().add('changeOrders', { ...data, number: nextNumber('changeOrders', 'number', 'CO', 3), requestedBy: byCustomer ? 'Customer' : 'Engineer', materialCost: 0, labourCost: 0, amount: 0, scheduleDays: 0, status: 'Requested', history: [note('Change requested')] }, myId())
  if (byCustomer) notify(ENGINEER, 'Change requested', `${data.description} · ${projectName(data.projectId)}`, '/engineer/change-orders', 'Customer')
  log('Change requested', data.description, '/engineer/change-orders', data.projectId)
  return c
}
export function quoteChange(id: string, materialCost: number, labourCost: number, scheduleDays: number, additionalWork = ''): string | null {
  const c = byId(getDb().changeOrders, id)
  if (!c || (c.status !== 'Requested' && c.status !== 'Quoted')) return 'This change order is already decided'
  const amount = sum([materialCost, labourCost])
  if (amount === 0) return 'Enter a positive or negative amount'
  const p = byId(getDb().projects, c.projectId)!
  const revisedEndDate = toISODate(addDays(parseISO(p.endDate), scheduleDays))
  s().update('changeOrders', id, { materialCost, labourCost, amount, scheduleDays, additionalWork, revisedEndDate, status: 'Quoted', history: [...c.history, note(`Quotation shared: ₹${amount.toLocaleString('en-IN')}`)] })
  notify(p.customerId, 'Quotation ready', `${c.description} · ₹${amount.toLocaleString('en-IN')}`, '/customer/changes', 'Customer')
  return null
}
/** Only a quoted change can be approved, so the contract changes exactly once. */
export function decideChange(id: string, approve: boolean, comments = ''): string | null {
  const c = byId(getDb().changeOrders, id)
  if (!c || c.status !== 'Quoted') return 'This change order is not waiting for approval'
  s().update('changeOrders', id, { status: approve ? 'Approved' : 'Rejected', approvedAt: approve ? nowISO() : undefined, customerComments: comments || c.customerComments, history: [...c.history, note(`${approve ? 'Approved' : 'Rejected'}${comments ? `: ${comments}` : ''}`)] })
  const p = byId(getDb().projects, c.projectId)!
  if (approve && c.scheduleDays) s().update('projects', p.id, { endDate: toISODate(addDays(parseISO(p.endDate), c.scheduleDays)) })
  notify(me()?.role === 'customer' ? ENGINEER : p.customerId, approve ? 'Change order approved' : 'Change order rejected', `${c.number} · ${c.description}`, me()?.role === 'customer' ? '/engineer/change-orders' : '/customer/changes', 'Customer')
  log(approve ? 'Change order approved' : 'Change order rejected', c.description, '/engineer/change-orders', c.projectId)
  return null
}
export function decideApproval(id: string, status: 'Approved' | 'Rejected' | 'Alternatives Requested', optionId: string | undefined, comments: string, references: FileRef[] = []): string | null {
  const a = byId(getDb().approvals, id)
  if (!a) return 'Approval not found'
  if (status === 'Approved' && !optionId) return 'Select an option first'
  s().update('approvals', id, { status, selectedOptionId: status === 'Approved' ? optionId : a.selectedOptionId, comments, references: [...(a.references ?? []), ...references], history: [...a.history, note(`${status}${comments ? `: ${comments}` : ''}`)] })
  notify(ENGINEER, 'Customer approval received', `${a.title}: ${status}`, '/engineer/approvals', 'Customer')
  log(`Design ${status.toLowerCase()}`, a.title, '/engineer/approvals', a.projectId)
  return null
}

// ───────────────────────── Daily reports ─────────────────────────
export function saveReport(data: Omit<DailyReport, 'id' | 'companyId' | 'createdAt' | 'updatedAt' | 'createdBy'>, id?: string) {
  if (id) s().update('dailyReports', id, data)
  const report = id ? byId(getDb().dailyReports, id)! : s().add('dailyReports', data, myId())
  if (report.status === 'Submitted') {
    notify(ENGINEER, 'Daily report submitted', `${projectName(report.projectId)} report awaits review`, '/engineer/daily-reports', 'Reports')
    log('Daily report submitted', projectName(report.projectId), '/engineer/daily-reports', report.projectId)
  }
  return report
}
export function reviewReport(id: string, approve: boolean, engineerRemarks: string) {
  const r = byId(getDb().dailyReports, id)
  if (!r || r.status !== 'Submitted') return
  s().update('dailyReports', id, { status: approve ? 'Approved' : 'Returned', engineerRemarks })
  notify(r.authorId, approve ? 'Report approved' : 'Report returned', `${projectName(r.projectId)} · ${engineerRemarks}`, '/employee/updates', 'Reports')
}
export function publishReport(id: string, hideInternal: boolean): string | null {
  const r = byId(getDb().dailyReports, id)
  if (!r || r.status !== 'Approved') return 'Approve the report before publishing it'
  s().update('dailyReports', id, { status: 'Published', hideInternal, publishedAt: nowISO() })
  const stage = byId(getDb().stages, r.stageId)
  if (r.photos.length) {
    s().addMany('gallery', r.photos.map((f) => ({ projectId: r.projectId, stage: stage?.title ?? 'General', floor: 'Site', date: r.date, caption: r.workDone, src: `file:${f.id}`, kind: f.mime.startsWith('video') ? ('video' as const) : ('image' as const), customerVisible: true, comments: [], reportId: r.id })), myId())
  }
  if (stage) publishStage(stage.id, true)
  notify(ownerOf(r.projectId), 'Construction update published', `New update for ${projectName(r.projectId)}`, '/customer/updates', 'Reports')
  log('Update published', projectName(r.projectId), '/engineer/daily-reports', r.projectId)
  return null
}

// ───────────────────────── Stages ─────────────────────────
export function updateStage(id: string, patch: Partial<Collections['stages']>): string | null {
  const stage = byId(getDb().stages, id)
  if (!stage) return 'Stage not found'
  const next = { ...stage, ...patch }
  if (next.completion < 0 || next.completion > 100) return 'Completion must be between 0 and 100'
  if (next.status === 'Verified' && next.completion < 100) return 'Only a 100% complete stage can be verified'
  if (next.completion > 0 && !next.actualStart) next.actualStart = today()
  if (next.completion >= 100 && !next.actualEnd) next.actualEnd = today()
  if (next.completion >= 100 && !['Completed', 'Verified'].includes(next.status)) next.status = 'Completed'
  next.verified = next.status === 'Verified'
  s().update('stages', id, next)
  return null
}
export function publishStage(id: string, silent = false) {
  const st = byId(getDb().stages, id)
  if (!st) return
  s().update('stages', id, { publishedCompletion: st.completion, publishedStatus: st.status })
  if (!silent) {
    notify(ownerOf(st.projectId), 'Construction update published', `${st.title}: ${Math.round(st.completion)}%`, '/customer/progress', 'Reports')
    log('Stage published', `${st.title} · ${projectName(st.projectId)}`, '/engineer/stages', st.projectId)
  }
}
/** Milestone that becomes billable when a stage is verified and has no request yet. */
export function billableMilestone(projectId: string, stageTitle: string) {
  const db = getDb()
  return db.milestones.find((m) => m.projectId === projectId && m.stageTitle === stageTitle && !db.paymentRequests.some((r) => r.milestoneId === m.id && r.state !== 'Cancelled'))
}

// ───────────────────────── Projects ─────────────────────────
export function createProject(
  data: Omit<Collections['projects'], 'id' | 'companyId' | 'createdAt' | 'updatedAt' | 'createdBy' | 'code' | 'image'> & { image?: string },
  stages: { title: string; weight: number }[],
  milestones: { title: string; percent: number; stageTitle: string }[] = DEFAULT_MILESTONES,
) {
  if (!weightsValid(stages)) throw new Error('Stage weights must add up to 100%')
  const p = s().add('projects', { ...data, code: nextNumber('projects', 'code', 'BLD', 3), image: data.image || `art:${artKindFor(data.type)}:${getDb().projects.length}:plan` }, myId())
  const span = Math.max(1, daysBetween(p.startDate, p.endDate)) / stages.length
  const at = (n: number) => toISODate(addDays(parseISO(p.startDate), Math.round(n)))
  s().addMany('stages', stages.map((st, i) => ({ projectId: p.id, title: st.title, description: '', order: i + 1, plannedStart: at(span * i), plannedEnd: at(span * (i + 1)), status: 'Not Started' as const, assigneeIds: [], budget: percentOf(p.estimatedCost, st.weight), actualCost: 0, weight: st.weight, completion: 0, publishedCompletion: 0, publishedStatus: 'Not Started' as const, checklist: [{ text: 'Materials checked', done: false }, { text: 'Work measured', done: false }, { text: 'Engineer inspection', done: false }], verified: false })), myId())
  s().addMany('milestones', milestones.map((m, i) => ({ projectId: p.id, title: m.title, percent: m.percent, stageTitle: m.stageTitle, order: i + 1, dueDate: at((span * stages.length * (i + 1)) / milestones.length) })), myId())
  log('Building added', p.name, `/engineer/buildings/${p.id}`, p.id)
  return p
}

// ───────────────────────── Attendance, leave, payroll ─────────────────────────
export function markAttendance(a: Pick<Attendance, 'employeeId' | 'projectId' | 'date' | 'status'> & Partial<Attendance>): string | null {
  const error = validateAttendance(getDb(), a, a.id)
  if (error) return error
  const hours = a.hours ?? hoursBetween(a.checkIn, a.checkOut)
  const record = { overtimeHours: 0, method: 'Manual' as const, approval: 'Approved' as const, ...a, hours }
  if (a.id) s().update('attendance', a.id, record)
  else s().add('attendance', record, myId())
  return null
}
export function checkIn(employeeId: string, projectId: string, method: Attendance['method'] = 'Manual', location?: string, selfie?: FileRef): string | null {
  const error = markAttendance({ employeeId, projectId, date: today(), status: 'Present', checkIn: nowTime(), method, location, selfie, approval: 'Pending', hours: 0 })
  if (!error) log('Checked in', `${byId(getDb().employees, employeeId)?.name} · ${projectName(projectId)}`, '/engineer/attendance', projectId)
  return error
}
export function checkOut(attendanceId: string, at = nowTime()): string | null {
  const a = byId(getDb().attendance, attendanceId)
  if (!a || !a.checkIn || a.checkOut) return 'There is no open check-in'
  const hours = hoursBetween(a.checkIn, at)
  const standard = getDb().settings.work.hoursPerDay + 1 // includes the lunch hour
  s().update('attendance', a.id, { checkOut: at, hours, overtimeHours: Math.max(0, Math.floor(hours - standard)), approval: 'Pending' })
  return null
}
export function approveAttendance(ids: string[], approval: 'Approved' | 'Rejected' = 'Approved') {
  ids.forEach((id) => s().update('attendance', id, { approval }))
}
export function requestLeave(data: { employeeId: string; type: string; from: string; to: string; reason: string }): string | null {
  const days = daysBetween(data.from, data.to) + 1
  if (days < 1) return 'End date must be on or after the start date'
  s().add('leaves', { ...data, days, status: 'Pending' }, myId())
  notify(ENGINEER, 'Leave requested', `${byId(getDb().employees, data.employeeId)?.name} · ${data.type}`, '/engineer/leaves', 'Employees')
  return null
}
export function decideLeave(id: string, approve: boolean) {
  const l = byId(getDb().leaves, id)
  if (!l || l.status !== 'Pending') return
  s().update('leaves', id, { status: approve ? 'Approved' : 'Rejected' })
  if (approve) {
    const e = byId(getDb().employees, l.employeeId)
    const projectId = getDb().projects.find((p) => p.employeeIds.includes(l.employeeId))?.id ?? getDb().projects[0]?.id ?? ''
    const unpaid = l.type === 'Unpaid Leave'
    for (let i = 0; i < l.days; i++) {
      const date = toISODate(addDays(parseISO(l.from), i))
      if (!getDb().attendance.some((a) => a.employeeId === l.employeeId && a.date === date)) {
        s().add('attendance', { employeeId: l.employeeId, projectId, date, status: unpaid ? 'Unpaid Leave' : 'Paid Leave', hours: 0, overtimeHours: 0, method: 'Manual', approval: 'Approved' }, myId())
      }
    }
    if (e && !unpaid) s().update('employees', e.id, { leaveBalance: Math.max(0, e.leaveBalance - l.days) })
  }
  notify(l.employeeId, approve ? 'Leave approved' : 'Leave rejected', `${l.type} from ${l.from}`, '/employee/leave', 'Employees')
}
export function savePayroll(employeeId: string, month: string, extra: { bonus?: number; incentive?: number; deductions?: number; contractAmount?: number; deductionNote?: string }): string | null {
  const db = getDb()
  const e = byId(db.employees, employeeId)
  if (!e) return 'Employee not found'
  const existing = db.payrolls.find((p) => p.employeeId === employeeId && p.month === month)
  if (existing?.status === 'Approved') return 'This payslip is already approved'
  const calc = computePayroll(db, e, month, extra)
  const record = { employeeId, month, ...calc, deductionNote: extra.deductionNote ?? '', status: 'Draft' as const }
  if (existing) s().update('payrolls', existing.id, record)
  else s().add('payrolls', record, myId())
  return null
}
export const approvePayroll = (id: string) => s().update('payrolls', id, { status: 'Approved' })
export function paySalary(payrollId: string, amount: number, mode: string): string | null {
  const p = byId(getDb().payrolls, payrollId)
  if (!p || p.status !== 'Approved') return 'Approve the payslip before paying'
  const due = payrollOutstanding(getDb(), p)
  if (!(amount > 0) || amount > due) return `Amount must be between 1 and ${due}`
  s().add('salaryPayments', { payrollId, employeeId: p.employeeId, date: today(), amount, mode }, myId())
  notify(p.employeeId, 'Salary paid', `₹${amount.toLocaleString('en-IN')} for ${p.month}`, '/employee/salary', 'Employees')
  log('Salary paid', byId(getDb().employees, p.employeeId)?.name ?? '', '/engineer/payroll')
  return null
}
export function requestAdvance(employeeId: string, amount: number, reason: string) {
  s().add('advances', { employeeId, amount, reason, date: today(), status: 'Requested' }, myId())
  notify(ENGINEER, 'Advance requested', `${byId(getDb().employees, employeeId)?.name} · ₹${amount.toLocaleString('en-IN')}`, '/engineer/payroll', 'Employees')
}
export function decideAdvance(id: string, status: 'Approved' | 'Rejected' | 'Paid') {
  const a = byId(getDb().advances, id)
  if (!a) return
  s().update('advances', id, { status, ...(status === 'Paid' ? { date: today() } : {}) })
  notify(a.employeeId, `Advance ${status.toLowerCase()}`, `₹${a.amount.toLocaleString('en-IN')}`, '/employee/salary', 'Employees')
}

// ───────────────────────── Complaints & service ─────────────────────────
export function raiseComplaint(data: { projectId: string; title: string; area: string; description: string; photos?: FileRef[] }) {
  s().add('complaints', { ...data, customerId: ownerOf(data.projectId), status: 'Open', history: [note('Complaint raised')] }, myId())
  notify(ENGINEER, 'Complaint raised', `${data.title} · ${projectName(data.projectId)}`, '/engineer/complaints', 'Customer')
  log('Complaint raised', data.title, '/engineer/complaints', data.projectId)
}
export function moveComplaint(id: string, status: Collections['complaints']['status'], detail = '', assigneeId?: string) {
  const c = byId(getDb().complaints, id)
  if (!c) return
  s().update('complaints', id, { status, ...(assigneeId ? { assigneeId } : {}), ...(detail ? { response: detail } : {}), history: [...c.history, note(`${status}${detail ? `: ${detail}` : ''}`)] })
  if (status === 'Assigned' && assigneeId) notify(assigneeId, 'Complaint assigned', `${c.title} · ${projectName(c.projectId)}`, '/employee/issues', 'Customer')
  if (status === 'Work Done' || status === 'Reopened') notify(ENGINEER, `Complaint ${status.toLowerCase()}`, c.title, '/engineer/complaints', 'Customer')
  if (['Assigned', 'Verified', 'Closed'].includes(status)) notify(c.customerId, `Complaint ${status.toLowerCase()}`, c.title, '/customer/complaints', 'Customer')
}
export function requestSiteVisit(data: { projectId: string; date: string; time: string; purpose: string }) {
  s().add('siteVisits', { ...data, customerId: ownerOf(data.projectId), status: 'Requested' }, myId())
  notify(ENGINEER, 'Site visit requested', `${projectName(data.projectId)} · ${data.date} ${data.time}`, '/engineer/site-visits', 'Customer')
}
export function moveSiteVisit(id: string, status: Collections['siteVisits']['status'], patch: { date?: string; time?: string } = {}) {
  const v = byId(getDb().siteVisits, id)
  if (!v) return
  s().update('siteVisits', id, { ...patch, status })
  const byCustomer = me()?.role === 'customer'
  notify(byCustomer ? ENGINEER : v.customerId, status === 'Confirmed' ? 'Site visit scheduled' : `Site visit ${status.toLowerCase()}`, `${patch.date ?? v.date} ${patch.time ?? v.time}`, byCustomer ? '/engineer/site-visits' : '/customer/visits', 'Customer')
}

// ───────────────────────── Messages ─────────────────────────
export function sendMessage(conversationId: string, text: string, attachments: FileRef[] = [], replyToId?: string) {
  const user = me()
  const c = byId(getDb().conversations, conversationId)
  if (!user || !c || (!text.trim() && !attachments.length)) return
  const from = partyOf(user)
  s().add('messages', { conversationId, senderId: from, text: text.trim(), attachments, replyToId, readBy: [from], important: c.type === 'Announcement' }, from)
  c.participantIds.filter((p) => p !== from).forEach((p) => {
    const portal = p.startsWith('cus') ? 'customer' : p === ENGINEER ? 'engineer' : 'employee'
    notify(p, 'Message received', `${user.name}: ${text.slice(0, 60)}`, `/${portal}/messages`, 'General')
  })
}
export function markConversationRead(conversationId: string, party: string) {
  const unread = getDb().messages.filter((m) => m.conversationId === conversationId && !m.readBy.includes(party))
  unread.forEach((m) => s().update('messages', m.id, { readBy: [...m.readBy, party] }))
}

// ───────────────────────── Sales ─────────────────────────
export function convertLeadToCustomer(leadId: string): string {
  const db = getDb()
  const l = byId(db.leads, leadId)!
  if (l.customerId) return l.customerId
  const existing = db.customers.find((c) => c.phone === l.phone)
  const c = existing ?? s().add('customers', { code: nextNumber('customers', 'code', 'CUS', 3), name: l.name, phone: l.phone, address: l.location, city: l.location, district: l.location, state: 'Tamil Nadu', pin: '', customerType: 'Individual', registeredOn: today(), loginAccess: false, notes: l.requirement }, myId())
  s().update('leads', leadId, { customerId: c.id, status: l.status === 'Lost' ? 'Follow-up' : l.status })
  return c.id
}
function projectDraft(name: string, customerId: string, contractValue: number, area: number, city: string, description: string) {
  return {
    name, customerId, type: 'Independent House', contractType: 'Full Construction', description, address: city, city, district: city, landArea: Math.round(area * 1.3), builtUpArea: area, areaUnit: 'Sqft',
    floors: 1, rooms: 4, ratePerSqft: area ? Math.round(contractValue / area) : 0, contractValue, materialBudget: percentOf(contractValue, 48), labourBudget: percentOf(contractValue, 24), machineryBudget: percentOf(contractValue, 5), otherBudget: percentOf(contractValue, 5), advance: percentOf(contractValue, 10), estimatedCost: percentOf(contractValue, 82), startDate: daysFromToday(14), endDate: daysFromToday(240), employeeIds: [], subcontractorIds: [], workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], status: 'Upcoming' as const,
  }
}
export function convertLeadToProject(leadId: string) {
  const customerId = convertLeadToCustomer(leadId)
  const l = byId(getDb().leads, leadId)!
  if (l.projectId) return l.projectId
  const p = createProject(projectDraft(`${l.name} - ${l.requirement}`, customerId, l.budget, 1500, l.location, l.requirement), getDb().settings.stageTemplate, getDb().settings.milestoneTemplate)
  s().update('leads', leadId, { projectId: p.id, status: 'Won' })
  return p.id
}
export function convertQuotation(id: string): string {
  const q = byId(getDb().quotations, id)!
  if (q.projectId) return q.projectId
  const p = createProject(projectDraft(q.projectName, q.customerId, quoteTotals(q).total, q.areaSqft, byId(getDb().customers, q.customerId)?.city ?? '', `Created from quotation ${q.number}`), getDb().settings.stageTemplate, getDb().settings.milestoneTemplate)
  s().update('quotations', id, { status: 'Converted', projectId: p.id, history: [...q.history, note('Converted to project')] })
  return p.id
}
export const cloneItems = (items: LineItem[]) => items.map((i) => ({ ...i, id: uid('li') }))
export function duplicateQuotation(id: string) {
  const q = byId(getDb().quotations, id)!
  const { id: _id, createdAt: _c, updatedAt: _u, projectId: _p, ...rest } = q
  return s().add('quotations', { ...rest, items: cloneItems(q.items), number: nextNumber('quotations', 'number', 'QT'), status: 'Draft', revision: 1, validTill: daysFromToday(30), history: [note(`Copied from ${q.number}`)] }, myId())
}

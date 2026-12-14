import { useState } from 'react'
import { Ban, Banknote, Check, CircleHelp, FileDown, ReceiptText, RotateCcw, Send, X } from 'lucide-react'
import type { CustomerPayment, PaymentRequest } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { ExportMenu } from '@/components/common/ExportMenu'
import { NoteHistory } from '@/components/common/shared'
import { Button, Card, PageHeader, StatCard, StatusBadge, Tabs } from '@/components/ui'
import { FileList } from '@/components/ui/fields'
import { askConfirm, openForm, run } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { getDb, useDb } from '@/store/db'
import { raiseClarification, reversePayment, sendRequestNotice, verifyPayment } from '@/store/actions'
import { confirmedPayments, projectFinance, requestBalance, requestPaid, requestStatus, revisedContract, sumBy } from '@/services/finance'
import { downloadPdf, type DocumentSpec } from '@/services/reports/export'
import { fmtDate, inr, today } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { recordPaymentForm, requestPaymentForm } from '../forms'

export function receiptSpec(p: CustomerPayment): DocumentSpec {
  const db = getDb()
  const project = db.projects.find((x) => x.id === p.projectId)!
  const customer = db.customers.find((x) => x.id === p.customerId)!
  const request = db.paymentRequests.find((x) => x.id === p.requestId)
  return {
    title: `Payment Receipt ${p.receiptNo}`, filename: p.receiptNo ?? p.id, demo: true, signature: true,
    meta: [['Received from', `${customer.name} · ${customer.phone}`], ['Building', project.name], ['Towards', request?.purpose ?? 'Payment on account'], ['Date', fmtDate(p.date)], ['Method', p.method], ['Transaction', p.reference || p.txnId]],
    tables: [{ columns: ['Particulars', 'Amount (₹)'], rows: [['Amount received', p.amount]] }, { heading: 'Account summary', columns: ['Item', 'Amount (₹)'], rows: [['Revised contract value', revisedContract(db, project)], ['Total confirmed payments', confirmedPayments(db, project.id)]], totals: ['Balance', revisedContract(db, project) - confirmedPayments(db, project.id)] }],
    notes: ['This is a demonstration document. No real money has been transferred.'],
  }
}

export function statementSpec(projectId: string): DocumentSpec {
  const db = getDb()
  const project = db.projects.find((x) => x.id === projectId)!
  const customer = db.customers.find((x) => x.id === project.customerId)!
  const f = projectFinance(db, project)
  const payments = db.payments.filter((p) => p.projectId === projectId && (p.status === 'Confirmed' || p.status === 'Reversed')).sort((a, b) => a.date.localeCompare(b.date))
  const changes = db.changeOrders.filter((c) => c.projectId === projectId && c.status === 'Approved')
  return {
    title: 'Customer Statement', filename: `statement-${project.name}`, demo: true,
    meta: [['Customer', customer.name], ['Building', project.name], ['Statement date', fmtDate(today())]],
    tables: [
      { heading: 'Contract', columns: ['Item', 'Amount (₹)'], rows: [['Original contract', f.original], ...changes.map((c) => [`${c.number}: ${c.description}`, c.amount])], totals: ['Revised contract value', f.revised] },
      { heading: 'Payments', columns: ['Date', 'Receipt', 'Method', 'Status', 'Amount (₹)'], rows: payments.map((p) => [fmtDate(p.date), p.receiptNo ?? '—', p.method, p.status, p.status === 'Confirmed' ? p.amount : 0]), totals: ['Total paid', '', '', '', f.received] },
      { heading: 'Position', columns: ['Item', 'Amount (₹)'], rows: [['Balance on contract', f.balance], ['Customer credit', f.credit], ['Currently due', f.due]] },
    ],
  }
}

export function RequestList({ projectId, customerId }: PageProps & { customerId?: string }) {
  const t = useT()
  const { db, eng, inScope, projectName, customerName } = useScope(projectId)
  const rows = db.paymentRequests.filter((r) => inScope(r) && (!customerId || r.customerId === customerId))
  const status = (r: PaymentRequest) => requestStatus(db, r)
  return (
    <ResourcePage<PaymentRequest>
      embedded
      title="Payment Requests"
      rows={rows}
      name={(r) => `${r.number} · ${r.purpose}`}
      sub={(r) => (projectId ? customerName(r.customerId) : `${projectName(r.projectId)} · ${customerName(r.customerId)}`)}
      status={status}
      tabs={['Draft', 'Requested', 'Viewed', 'Under Verification', 'Partially Paid', 'Overdue', 'Paid', 'Disputed', 'Cancelled']}
      columns={[
        { label: 'Amount', value: (r) => r.amount, kind: 'money' },
        { label: 'Paid', value: (r) => requestPaid(db, r.id), kind: 'money' },
        { label: 'Balance', value: (r) => (r.state === 'Cancelled' ? 0 : requestBalance(db, r)), kind: 'money' },
        { label: 'Due date', value: (r) => r.dueDate, kind: 'date' },
        { label: 'Status', value: status, kind: 'status' },
        { label: 'Milestone', value: (r) => db.milestones.find((m) => m.id === r.milestoneId)?.title ?? '—', detailOnly: true },
      ]}
      filters={[{ label: 'Customer', get: (r) => customerName(r.customerId) }, ...(projectId ? [] : [{ label: 'Building', get: (r: PaymentRequest) => projectName(r.projectId) }])]}
      dateOf={(r) => r.dueDate}
      add={eng ? { label: 'Request Payment', onClick: () => requestPaymentForm(projectId) } : undefined}
      actions={eng ? [
        { label: 'Send to customer', icon: <Send size={15} />, variant: 'primary', show: (r) => r.state === 'Draft', onClick: (r) => void run(() => sendRequestNotice(r.id), 'Demo notification sent') },
        { label: 'Record payment', icon: <Banknote size={15} />, variant: 'success', show: (r) => r.state !== 'Cancelled' && r.state !== 'Draft' && requestBalance(db, r) > 0, onClick: (r) => recordPaymentForm(r.projectId, r.id) },
        { label: 'Reply', icon: <CircleHelp size={15} />, show: (r) => r.clarifications.length > 0, onClick: (r) => openForm({ title: 'Reply to clarification', fields: [{ name: 'text', label: 'Reply', type: 'textarea', required: true }], submitLabel: 'Submit', onSubmit: (v) => { raiseClarification(r.id, String(v.text)) } }) },
        { label: 'Send reminder', icon: <Send size={15} />, show: (r) => status(r) === 'Overdue', onClick: (r) => void run(() => sendRequestNotice(r.id), 'Demo reminder sent') },
        { label: 'Cancel request', icon: <Ban size={15} />, show: (r) => r.state !== 'Cancelled' && requestPaid(db, r.id) === 0, onClick: (r) => askConfirm({ title: 'Cancel payment request?', body: 'It stays in history as cancelled.', danger: true, onConfirm: () => useDb.getState().update('paymentRequests', r.id, { state: 'Cancelled' }) }) },
      ] : undefined}
      detail={(r) => (
        <>
          <FileList files={r.attachments} />
          <div>
            <h3 className="mb-1 text-sm font-bold">{t('Payments')}</h3>
            {db.payments.filter((p) => p.requestId === r.id).map((p) => <p key={p.id} className="flex items-center justify-between gap-2 py-1 text-sm"><span>{fmtDate(p.date)} · {p.method}</span><span className="flex items-center gap-2"><span className="num">{inr(p.amount)}</span><StatusBadge status={p.status} /></span></p>)}
          </div>
          <NoteHistory notes={r.clarifications} title="Clarifications" />
        </>
      )}
    />
  )
}

export function PaymentList({ projectId, customerId }: PageProps & { customerId?: string }) {
  const { db, eng, inScope, projectName, customerName } = useScope(projectId)
  const rows = db.payments.filter((p) => inScope(p) && (!customerId || p.customerId === customerId)).sort((a, b) => b.date.localeCompare(a.date))
  return (
    <ResourcePage<CustomerPayment>
      embedded
      title="Transactions"
      rows={rows}
      name={(p) => `${inr(p.amount)} · ${customerName(p.customerId)}`}
      sub={(p) => projectName(p.projectId)}
      status={(p) => p.status}
      tabs={['Pending Verification', 'Confirmed', 'Rejected', 'Reversed']}
      columns={[
        { label: 'Date', value: (p) => p.date, kind: 'date' },
        { label: 'Method', value: (p) => p.method },
        { label: 'Receipt', value: (p) => p.receiptNo ?? '—' },
        { label: 'Status', value: (p) => p.status, kind: 'status' },
        { label: 'Amount', value: (p) => p.amount, kind: 'money' },
        { label: 'Transaction ID', value: (p) => p.txnId, detailOnly: true },
        { label: 'Reference', value: (p) => p.reference || '—', detailOnly: true },
        { label: 'Reversal reason', value: (p) => p.reverseReason || '—', detailOnly: true },
      ]}
      filters={[{ label: 'Method', get: (p) => p.method }, { label: 'Customer', get: (p) => customerName(p.customerId) }]}
      dateOf={(p) => p.date}
      add={eng ? { label: 'Record Payment', onClick: () => recordPaymentForm(projectId) } : undefined}
      actions={[
        { label: 'Download receipt', icon: <ReceiptText size={15} />, variant: 'primary', show: (p) => p.status === 'Confirmed', onClick: (p) => void run(() => downloadPdf(receiptSpec(p))) },
        ...(eng ? [
          { label: 'Verify and confirm', icon: <Check size={15} />, variant: 'success' as const, show: (p: CustomerPayment) => p.status === 'Pending Verification', onClick: (p: CustomerPayment) => askConfirm({ title: 'Confirm this payment?', body: `Confirm only after checking that ${inr(p.amount)} was actually received. A screenshot alone is not proof.`, confirmLabel: 'Confirm payment', success: 'Payment verified', onConfirm: () => verifyPayment(p.id, true) }) },
          { label: 'Reject', icon: <X size={15} />, show: (p: CustomerPayment) => p.status === 'Pending Verification', onClick: (p: CustomerPayment) => askConfirm({ title: 'Reject this payment?', body: 'The customer will be told it was not verified.', danger: true, confirmLabel: 'Reject', onConfirm: () => verifyPayment(p.id, false) }) },
          { label: 'Reverse', icon: <RotateCcw size={15} />, show: (p: CustomerPayment) => p.status === 'Confirmed', onClick: (p: CustomerPayment) => openForm({ title: 'Reverse payment', description: 'The original entry is kept in history.', fields: [{ name: 'reason', label: 'Reason', type: 'textarea', required: true }], submitLabel: 'Reverse', success: 'Payment reversed', onSubmit: (v) => reversePayment(p.id, String(v.reason)) }) },
        ] : []),
      ]}
      detail={(p) => <FileList files={p.proof} />}
    />
  )
}

export function MilestoneSchedule({ projectId }: { projectId: string }) {
  const t = useT()
  const { db, eng } = useScope(projectId)
  const project = db.projects.find((p) => p.id === projectId)!
  return (
    <Card>
      <h2 className="mb-2 font-semibold">{t('Milestone schedule')}</h2>
      <ul className="divide-y divide-line">
        {db.milestones.filter((m) => m.projectId === projectId).sort((a, b) => a.order - b.order).map((m) => {
          const r = db.paymentRequests.find((x) => x.milestoneId === m.id && x.state !== 'Cancelled')
          const stage = db.stages.find((s) => s.projectId === projectId && s.title === m.stageTitle)
          const eligible = !r && !!stage && (eng ? stage.completion : stage.publishedCompletion) >= 100
          const amount = r?.amount ?? Math.round((project.contractValue * m.percent) / 100)
          return (
            <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <div className="min-w-40 flex-1">
                <p className="text-sm font-semibold">{t(m.title)} <span className="num text-muted">({m.percent}%)</span></p>
                <p className="text-xs text-muted">{t('Due date')}: {fmtDate(r?.dueDate ?? m.dueDate)}{r ? ` · ${t('Paid')} ${inr(requestPaid(db, r.id))} · ${t('Balance')} ${inr(requestBalance(db, r))}` : ''}</p>
              </div>
              <span className="num text-sm font-bold">{inr(amount)}</span>
              <StatusBadge status={r ? requestStatus(db, r) : eligible ? 'Ready' : 'Upcoming'} />
              {eng && eligible && <Button size="sm" variant="primary" onClick={() => requestPaymentForm(projectId, m.id)}>{t('Request')}</Button>}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export default function PaymentsPage({ projectId }: PageProps) {
  const t = useT()
  const { db, inScope } = useScope(projectId)
  const [tab, setTab] = useState<'requests' | 'transactions' | 'milestones'>(() => (window.location.search.includes('view=transactions') ? 'transactions' : 'requests'))
  const requests = db.paymentRequests.filter((r) => inScope(r) && r.state === 'Sent')
  const payments = db.payments.filter(inScope)
  const pending = payments.filter((p) => p.status === 'Pending Verification')
  return (
    <div className="page-in">
      {!projectId && <PageHeader title="Payments" actions={<ExportMenu build={() => ({ title: 'Payment collection', filename: 'payment-collection', demo: true, tables: [{ columns: ['Date', 'Receipt', 'Customer', 'Building', 'Method', 'Status', 'Amount'], rows: payments.map((p) => [fmtDate(p.date), p.receiptNo ?? '—', db.customers.find((c) => c.id === p.customerId)?.name ?? '', db.projects.find((x) => x.id === p.projectId)?.name ?? '', p.method, p.status, p.amount]), totals: ['Confirmed total', '', '', '', '', '', sumBy(payments.filter((p) => p.status === 'Confirmed'), (p) => p.amount)] }] })} />} />}
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="Total received" tone="green" value={inr(sumBy(payments.filter((p) => p.status === 'Confirmed'), (p) => p.amount), true)} />
        <StatCard label="Outstanding requests" tone="amber" value={inr(sumBy(requests, (r) => requestBalance(db, r)), true)} />
        <StatCard label="Overdue" tone="red" value={requests.filter((r) => requestStatus(db, r) === 'Overdue').length} />
        <StatCard label="Awaiting verification" value={pending.length} />
      </div>
      <Tabs className="mb-3 max-w-lg" value={tab} onChange={setTab} tabs={[{ id: 'requests', label: 'Requests' }, { id: 'transactions', label: 'Transactions', count: pending.length || undefined }, ...(projectId ? [{ id: 'milestones' as const, label: 'Milestones' }] : [])]} />
      {tab === 'requests' && <RequestList projectId={projectId} />}
      {tab === 'transactions' && <PaymentList projectId={projectId} />}
      {tab === 'milestones' && projectId && <MilestoneSchedule projectId={projectId} />}
      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><FileDown size={13} />{t('Online payments in this app are simulations. No real money moves.')}</p>
    </div>
  )
}

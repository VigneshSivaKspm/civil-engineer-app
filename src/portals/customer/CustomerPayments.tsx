import { useEffect } from 'react'
import { CircleHelp, FileDown, ReceiptText, Smartphone } from 'lucide-react'
import { Button, Card, EmptyState, ErrorState, KeyValues, PageHeader, Section, StatCard, StatusBadge } from '@/components/ui'
import { FileList } from '@/components/ui/fields'
import { openForm, run } from '@/components/ui/dialogs'
import { NoteHistory } from '@/components/common/shared'
import { useT } from '@/i18n'
import { markRequestViewed, raiseClarification, submitPayment } from '@/store/actions'
import { projectFinance, requestBalance, requestPaid, requestStatus } from '@/services/finance'
import { downloadPdf } from '@/services/reports/export'
import { fmtDate, inr, uid } from '@/utils/format'
import { PAYMENT_METHODS } from '@/data/constants'
import { MilestoneSchedule, receiptSpec, statementSpec } from '@/features/finance/PaymentsPage'
import type { PaymentRequest } from '@/types'
import { useCustomer } from './hooks'
import { BuildingSwitcher } from './CustomerHome'

function payForm(r: PaymentRequest, balance: number) {
  // One transaction id per opened form, so submitting twice cannot create two payments.
  const txnId = uid('TXN')
  openForm({
    title: 'Submit demo payment',
    description: 'This is a simulation. No money is transferred. Your engineer must verify it before it counts.',
    fields: [
      { name: 'amount', label: 'Amount (₹)', type: 'money', required: true, min: 1 },
      { name: 'method', label: 'Payment method', type: 'select', options: PAYMENT_METHODS, required: true },
      { name: 'reference', label: 'Transaction reference', required: true, help: 'UPI ID, cheque number or bank reference' },
      { name: 'proof', label: 'Payment proof', type: 'files' },
    ],
    initial: { amount: balance, method: 'Demo Online Payment', reference: `DEMO-${txnId.slice(-6).toUpperCase()}` },
    submitLabel: 'Submit payment',
    success: 'Submitted for verification',
    onSubmit: (v) => submitPayment({ txnId, projectId: r.projectId, requestId: r.id, amount: Number(v.amount), method: String(v.method), reference: String(v.reference), proof: v.proof as never }),
  })
}

export default function CustomerPayments() {
  const t = useT()
  const { db, view, project, canSeePayments } = useCustomer()
  const requests = view.requests.filter((r) => r.projectId === project?.id && r.state !== 'Cancelled').sort((a, b) => b.dueDate.localeCompare(a.dueDate))
  const unseen = requests.filter((r) => !r.viewedAt).map((r) => r.id).join()
  useEffect(() => {
    if (canSeePayments && unseen) unseen.split(',').forEach(markRequestViewed)
  }, [unseen, canSeePayments])
  if (!canSeePayments) return <ErrorState title="Payments are hidden" message="This family member does not have permission to see payment information." />
  if (!project) return <Card><EmptyState title="No buildings yet" /></Card>
  const f = projectFinance(db, project)
  const payments = view.payments.filter((p) => p.projectId === project.id).sort((a, b) => b.date.localeCompare(a.date))

  return (
    <div className="page-in space-y-3">
      <PageHeader title="Payments" actions={<Button onClick={() => void run(() => downloadPdf(statementSpec(project.id)))}><FileDown size={16} />{t('Statement')}</Button>} />
      <BuildingSwitcher />
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="Revised contract" value={inr(f.revised, true)} />
        <StatCard label="Paid" tone="green" value={inr(f.received, true)} />
        <StatCard label="Balance" tone="amber" value={inr(f.balance, true)} />
        <StatCard label="Due now" tone="red" value={inr(f.due, true)} />
      </div>
      <Section title="Payment Requests">
        {requests.length === 0 ? <EmptyState title="No payment requests" /> : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {requests.map((r) => {
              const balance = requestBalance(db, r)
              const status = requestStatus(db, r)
              return (
                <li key={r.id} className="rounded-xl border border-line p-3.5">
                  <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="font-semibold break-words">{r.purpose}</p><p className="text-xs text-muted">{r.number}</p></div><StatusBadge status={status} /></div>
                  <div className="mt-2"><KeyValues items={[['Amount', inr(r.amount)], ['Paid', inr(requestPaid(db, r.id))], ['Balance', inr(balance)], ['Due date', fmtDate(r.dueDate)]]} /></div>
                  <FileList files={r.attachments} />
                  <NoteHistory notes={r.clarifications} title="Clarifications" />
                  <div className="mt-3 flex flex-wrap gap-2">
                    {balance > 0 && status !== 'Under Verification' && <Button variant="primary" onClick={() => payForm(r, balance)}><Smartphone size={16} />{t('Pay (demo)')}</Button>}
                    <Button onClick={() => openForm({ title: 'Request clarification', fields: [{ name: 'text', label: 'Your question', type: 'textarea', required: true }, { name: 'dispute', label: 'I disagree with this request (mark as disputed)', type: 'checkbox' }], submitLabel: 'Send', success: 'Sent to your engineer', onSubmit: (v) => { raiseClarification(r.id, String(v.text), !!v.dispute) } })}><CircleHelp size={16} />{t('Ask')}</Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Section>
      <Section title="Payment history">
        {payments.length === 0 ? <EmptyState title="No payments yet" /> : (
          <ul className="divide-y divide-line">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="min-w-36 flex-1"><span className="num block text-sm font-bold">{inr(p.amount)}</span><span className="text-xs text-muted">{fmtDate(p.date)} · {t(p.method)}{p.reference ? ` · ${p.reference}` : ''}</span></span>
                <StatusBadge status={p.status} />
                {p.status === 'Confirmed' && <Button size="sm" onClick={() => void run(() => downloadPdf(receiptSpec(p)))}><ReceiptText size={14} />{t('Receipt')}</Button>}
              </li>
            ))}
          </ul>
        )}
      </Section>
      <MilestoneSchedule projectId={project.id} />
      <p className="text-xs text-muted">{t('Online payments in this app are simulations. No real money moves.')}</p>
    </div>
  )
}

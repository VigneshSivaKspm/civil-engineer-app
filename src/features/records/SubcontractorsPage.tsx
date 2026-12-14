import { Check, IndianRupee, Ruler } from 'lucide-react'
import type { Subcontractor } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { addRecord, archiveActions, editAction } from '@/components/common/crud'
import { Button, ProgressBar, StatusBadge } from '@/components/ui'
import { openForm, run } from '@/components/ui/dialogs'
import type { Field } from '@/components/ui/SchemaForm'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { paySubcontractor } from '@/store/actions'
import { subcontractTotals } from '@/services/finance'
import { EXPENSE_MODES } from '@/data/constants'
import { fmtDate, inr, today, uid } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { projectOptions } from '../forms'

const fields: Field[] = [
  { name: 'name', label: 'Full name', required: true },
  { name: 'company', label: 'Company name' },
  { name: 'phone', label: 'Mobile number', type: 'tel', required: true },
  { name: 'trade', label: 'Trade', type: 'select', options: ['Electrical', 'Plumbing', 'Painting', 'Flooring', 'Carpentry', 'Fabrication', 'Waterproofing', 'Interior', 'Excavation', 'Other'], required: true },
  { name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions(), required: true },
  { name: 'work', label: 'Work description', required: true, full: true },
  { name: 'contractValue', label: 'Contract value (₹)', type: 'money', required: true, min: 1 },
  { name: 'retentionPct', label: 'Retention %', type: 'number', max: 100 },
  { name: 'progress', label: 'Progress %', type: 'number', max: 100 },
]

function Bills({ s }: { s: Subcontractor }) {
  const t = useT()
  const db = useDb((x) => x.db)
  const totals = subcontractTotals(db, s)
  const payments = db.expenses.filter((e) => e.refType === 'subcontract' && e.refId === s.id && e.status === 'Approved')
  const approve = (id: string) => useDb.getState().update('subcontractors', s.id, { bills: s.bills.map((b) => (b.id === id ? { ...b, status: 'Approved' as const } : b)) })
  return (
    <div className="space-y-3">
      <ProgressBar value={s.progress} />
      <div className="grid grid-cols-2 gap-2 text-sm">
        {([['Billed (approved)', totals.billed], ['Retention held', totals.retention], ['Paid', totals.paid], ['Outstanding', totals.outstanding]] as const).map(([k, v]) => (
          <div key={k} className="rounded-xl bg-surface2 p-2.5"><p className="text-xs text-muted">{t(k)}</p><p className="num font-bold">{inr(v)}</p></div>
        ))}
      </div>
      <h3 className="text-sm font-bold">{t('Measurements and running bills')}</h3>
      {s.bills.length === 0 && <p className="text-sm text-muted">{t('Nothing here yet')}</p>}
      <ul className="space-y-2">
        {s.bills.map((b) => (
          <li key={b.id} className="rounded-xl border border-line p-2.5 text-sm">
            <div className="flex justify-between gap-2"><span className="min-w-0 break-words">{b.measurement}</span><b className="num shrink-0">{inr(b.amount)}</b></div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="text-xs text-muted">{fmtDate(b.date)}</span>
              {b.status === 'Approved' ? <StatusBadge status="Approved" /> : <Button size="sm" variant="success" onClick={() => void run(() => approve(b.id), 'Bill approved')}><Check size={14} />{t('Approve bill')}</Button>}
            </div>
          </li>
        ))}
      </ul>
      {payments.length > 0 && <>
        <h3 className="text-sm font-bold">{t('Payments')}</h3>
        <ul className="space-y-1">{payments.map((e) => <li key={e.id} className="flex justify-between text-sm"><span>{fmtDate(e.date)} · {t(e.mode)}</span><span className="num font-semibold">{inr(e.amount)}</span></li>)}</ul>
      </>}
    </div>
  )
}

const addBill = (s: Subcontractor) =>
  openForm({
    title: 'Add running bill',
    fields: [
      { name: 'measurement', label: 'Measurement and work done', required: true, full: true },
      { name: 'amount', label: 'Amount (₹)', type: 'money', required: true, min: 1 },
      { name: 'date', label: 'Date', type: 'date', required: true },
    ],
    initial: { date: today() },
    onSubmit: (v) => {
      useDb.getState().update('subcontractors', s.id, { bills: [...s.bills, { id: uid('bill'), date: String(v.date), measurement: String(v.measurement), amount: Number(v.amount), status: 'Submitted' }] })
    },
  })

const pay = (s: Subcontractor) =>
  openForm({
    title: 'Pay subcontractor',
    description: 'Advance and running payments are recorded as project expenses.',
    fields: [{ name: 'amount', label: 'Amount (₹)', type: 'money', required: true, min: 1 }, { name: 'mode', label: 'Payment mode', type: 'select', options: EXPENSE_MODES.filter((m) => m !== 'Credit'), required: true }],
    initial: { mode: 'Bank Transfer', amount: Math.max(0, subcontractTotals(useDb.getState().db, s).outstanding) || '' },
    success: 'Payment recorded',
    onSubmit: (v) => paySubcontractor(s.id, Number(v.amount), String(v.mode)),
  })

export default function SubcontractorsPage({ projectId }: PageProps) {
  const { db, inScope, projectName } = useScope(projectId)
  return (
    <ResourcePage<Subcontractor>
      embedded={!!projectId}
      title="Subcontractors"
      rows={db.subcontractors.filter(inScope)}
      name={(s) => s.name}
      sub={(s) => `${s.trade} · ${projectName(s.projectId)}`}
      columns={[
        { label: 'Contract value', value: (s) => s.contractValue, kind: 'money' },
        { label: 'Paid', value: (s) => subcontractTotals(db, s).paid, kind: 'money' },
        { label: 'Outstanding', value: (s) => subcontractTotals(db, s).outstanding, kind: 'money' },
        { label: 'Progress %', value: (s) => s.progress, kind: 'number' },
        { label: 'Work description', value: (s) => s.work, detailOnly: true },
        { label: 'Mobile number', value: (s) => s.phone, detailOnly: true },
        { label: 'Company name', value: (s) => s.company ?? '—', detailOnly: true },
        { label: 'Retention %', value: (s) => s.retentionPct, kind: 'number', detailOnly: true },
      ]}
      filters={[{ label: 'Trade', get: (s) => s.trade }, { label: 'Building', get: (s) => projectName(s.projectId) }]}
      add={{ label: 'Add Subcontractor', onClick: () => addRecord('subcontractors', { title: 'Add Subcontractor', fields, initial: { projectId, retentionPct: 5, progress: 0 }, extra: () => ({ bills: [] }) }) }}
      actions={[
        { label: 'Add bill', icon: <Ruler size={15} />, onClick: addBill },
        { label: 'Pay', icon: <IndianRupee size={15} />, variant: 'primary', onClick: pay },
        editAction('subcontractors', { title: 'Edit Subcontractor', fields }),
        ...archiveActions('subcontractors', (s) => (subcontractTotals(useDb.getState().db, s).outstanding > 0 ? 'Settle the outstanding amount before archiving' : null)),
      ]}
      detail={(s) => <Bills s={s} />}
    />
  )
}

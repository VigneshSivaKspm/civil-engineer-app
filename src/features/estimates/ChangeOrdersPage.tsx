import { Check, Plus, Calculator, X } from 'lucide-react'
import type { ChangeOrder } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { NoteHistory } from '@/components/common/shared'
import { FileList } from '@/components/ui/fields'
import { openForm } from '@/components/ui/dialogs'
import { decideChange, quoteChange, requestChange } from '@/store/actions'
import { fmtDate, inr } from '@/utils/format'
import { usePaymentsHidden, useScope, type PageProps } from '../scope'
import { projectOptions } from '../forms'

export function changeRequestForm(projectId?: string) {
  openForm({
    title: 'Request Changes',
    fields: [
      { name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions(), required: true, full: true, showIf: () => !projectId },
      { name: 'description', label: 'Description of the additional work', type: 'textarea', required: true },
      { name: 'images', label: 'Reference images', type: 'files' },
      { name: 'customerComments', label: 'Comments', type: 'textarea' },
    ],
    submitLabel: 'Submit',
    success: 'Change request submitted',
    onSubmit: (v) => { requestChange({ projectId: projectId ?? String(v.projectId), description: String(v.description), images: v.images as never, customerComments: String(v.customerComments) }) },
  })
}
export const quoteForm = (c: ChangeOrder) =>
  openForm({
    title: `Quote ${c.number}`,
    description: 'Use negative amounts for a reduction in scope.',
    fields: [
      { name: 'materialCost', label: 'Additional material cost (₹)', type: 'money', min: -1e9 },
      { name: 'labourCost', label: 'Additional labour cost (₹)', type: 'money', min: -1e9 },
      { name: 'scheduleDays', label: 'Schedule impact (days)', type: 'number', min: -365 },
      { name: 'additionalWork', label: 'Additional work', type: 'textarea' },
    ],
    initial: { materialCost: c.materialCost, labourCost: c.labourCost, scheduleDays: c.scheduleDays, additionalWork: c.additionalWork },
    submitLabel: 'Share quotation',
    success: 'Quotation shared with the customer',
    onSubmit: (v) => quoteChange(c.id, Number(v.materialCost), Number(v.labourCost), Number(v.scheduleDays), String(v.additionalWork)),
  })
export const decideForm = (c: ChangeOrder, approve: boolean) =>
  openForm({
    title: approve ? 'Approve cost' : 'Reject quotation',
    description: approve ? `${inr(c.amount)} will be added to the contract value once.` : c.description,
    fields: [{ name: 'comments', label: 'Comments', type: 'textarea' }],
    submitLabel: approve ? 'Approve' : 'Reject',
    success: approve ? 'Change order approved' : 'Change order rejected',
    onSubmit: (v) => decideChange(c.id, approve, String(v.comments)),
  })

export default function ChangeOrdersPage({ projectId }: PageProps) {
  const { db, user, eng, inScope, projectName } = useScope(projectId)
  const customer = user.role === 'customer'
  const moneyHidden = usePaymentsHidden()
  return (
    <ResourcePage<ChangeOrder>
      embedded={!!projectId}
      title={customer ? 'Change Requests' : 'Change Orders'}
      rows={db.changeOrders.filter(inScope)}
      name={(c) => `${c.number} · ${c.description}`}
      sub={(c) => projectName(c.projectId)}
      status={(c) => c.status}
      tabs={['Requested', 'Quoted', 'Approved', 'Rejected']}
      columns={[
        ...(moneyHidden ? [] : [{ label: 'Total additional amount', value: (c: ChangeOrder) => c.amount, kind: 'money' as const }]),
        { label: 'Schedule impact (days)', value: (c) => c.scheduleDays, kind: 'number' },
        { label: 'Requested by', value: (c) => c.requestedBy },
        { label: 'Status', value: (c) => c.status, kind: 'status' },
        { label: 'Original agreement', value: (c) => db.projects.find((p) => p.id === c.projectId)?.code ?? '—', detailOnly: true },
        { label: 'Additional work', value: (c) => c.additionalWork || '—', detailOnly: true },
        ...(customer ? [] : [{ label: 'Additional material cost', value: (c: ChangeOrder) => c.materialCost, kind: 'money' as const, detailOnly: true }, { label: 'Additional labour cost', value: (c: ChangeOrder) => c.labourCost, kind: 'money' as const, detailOnly: true }]),
        { label: 'Revised completion date', value: (c) => (c.revisedEndDate ? fmtDate(c.revisedEndDate) : '—'), detailOnly: true },
        { label: 'Customer comments', value: (c) => c.customerComments || '—', detailOnly: true },
        { label: 'Approval date', value: (c) => (c.approvedAt ? fmtDate(c.approvedAt) : '—'), detailOnly: true },
      ]}
      filters={projectId ? [] : [{ label: 'Building', get: (c) => projectName(c.projectId) }]}
      add={{ label: customer ? 'Request Changes' : 'New change order', onClick: () => changeRequestForm(projectId) }}
      actions={[
        ...(eng ? [{ label: 'Prepare quotation', icon: <Calculator size={15} />, variant: 'primary' as const, show: (c: ChangeOrder) => c.status === 'Requested' || c.status === 'Quoted', onClick: quoteForm }] : []),
        { label: eng ? 'Record customer approval' : 'Approve cost', icon: <Check size={15} />, variant: 'success', show: (c) => c.status === 'Quoted' && !moneyHidden, onClick: (c) => decideForm(c, true) },
        { label: 'Reject', icon: <X size={15} />, show: (c) => c.status === 'Quoted' && !moneyHidden, onClick: (c) => decideForm(c, false) },
      ]}
      detail={(c) => <><FileList files={c.images} />{!moneyHidden && <NoteHistory notes={c.history} />}</>}
      emptyHint="Extra or removed work is priced and approved here before it changes the contract."
      lead={(c) => (c.status === 'Requested' ? <Plus size={18} className="shrink-0 text-accent" /> : undefined)}
    />
  )
}

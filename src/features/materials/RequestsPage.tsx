import { Check, PackageCheck, ShoppingCart, Warehouse, X, Send } from 'lucide-react'
import type { MaterialRequest } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { FileList } from '@/components/ui/fields'
import { openForm, run } from '@/components/ui/dialogs'
import { useDb } from '@/store/db'
import { approveRequest, convertRequestToPO, issueFromStock, rejectRequest } from '@/store/actions'
import { hasPermission } from '@/services/permissions'
import { stockLevel } from '@/services/inventory'
import { daysFromToday, num } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { materialRequestForm, supplierOptions } from '../forms'

export default function RequestsPage({ projectId }: PageProps) {
  const { db, user, eng, inScope, projectName, employeeName, materialName } = useScope(projectId)
  const receiver = !eng && hasPermission(db, user, 'receive_materials')
  const rows = db.materialRequests.filter((r) => inScope(r) && (eng || receiver || r.requestedBy === user.employeeId) && (!eng || r.status !== 'Draft'))

  const approve = (r: MaterialRequest) =>
    openForm({
      title: 'Approve request',
      description: `Stock at site: ${num(stockLevel(db, r.projectId, r.materialId).free)} ${r.unit}`,
      fields: [{ name: 'qty', label: `Approved quantity (${r.unit})`, type: 'number', required: true, min: 0.01 }],
      initial: { qty: r.qty },
      submitLabel: 'Approve',
      success: 'Material approved',
      onSubmit: (v) => approveRequest(r.id, Number(v.qty)),
    })
  const reject = (r: MaterialRequest) =>
    openForm({ title: 'Reject request', fields: [{ name: 'reason', label: 'Reason', type: 'textarea', required: true }], submitLabel: 'Reject', onSubmit: (v) => rejectRequest(r.id, String(v.reason)) })
  const toPO = (r: MaterialRequest) => {
    const material = db.materials.find((m) => m.id === r.materialId)
    openForm({
      title: 'Convert to purchase order',
      fields: [
        { name: 'supplierId', label: 'Supplier', type: 'select', options: supplierOptions, required: true, full: true },
        { name: 'rate', label: `Rate per ${r.unit} (₹)`, type: 'money', required: true, min: 0.01 },
        { name: 'taxPct', label: 'Tax %', type: 'number', max: 50 },
        { name: 'expectedDate', label: 'Expected delivery', type: 'date', required: true },
      ],
      initial: { rate: material?.unitPrice, taxPct: material?.category === 'Cement' ? 28 : 18, expectedDate: daysFromToday(3) },
      submitLabel: 'Create order',
      success: 'Purchase order created',
      onSubmit: (v) => convertRequestToPO(r.id, String(v.supplierId), Number(v.rate), Number(v.taxPct), String(v.expectedDate)),
    })
  }

  return (
    <ResourcePage<MaterialRequest>
      embedded={!!projectId}
      title="Material Requests"
      rows={rows}
      name={(r) => `${num(r.approvedQty ?? r.qty)} ${r.unit} · ${materialName(r.materialId)}`}
      sub={(r) => projectName(r.projectId)}
      status={(r) => r.status}
      tabs={['Draft', 'Requested', 'Approved', 'Ordered', 'Partially Received', 'Received', 'Issued', 'Rejected', 'Closed'].filter((s) => (eng ? s !== 'Draft' : true))}
      columns={[
        { label: 'Requested by', value: (r) => employeeName(r.requestedBy) },
        { label: 'Required date', value: (r) => r.requiredDate, kind: 'date' },
        { label: 'Priority', value: (r) => r.priority },
        ...(eng ? [{ label: 'Estimated cost', value: (r: MaterialRequest) => r.estimatedCost, kind: 'money' as const }] : []),
        { label: 'Status', value: (r) => r.status, kind: 'status' },
        { label: 'Requested quantity', value: (r) => `${num(r.qty)} ${r.unit}`, detailOnly: true },
        { label: 'Brand / grade', value: (r) => [r.brand, r.grade].filter(Boolean).join(' · ') || '—', detailOnly: true },
        { label: 'Specification', value: (r) => r.specification || '—', detailOnly: true },
        { label: 'Current stock', value: (r) => `${num(r.currentStock)} ${r.unit}`, detailOnly: true },
        { label: 'Purpose', value: (r) => r.purpose, detailOnly: true },
        { label: 'Remarks', value: (r) => r.remarks || '—', detailOnly: true },
        { label: 'Rejection reason', value: (r) => r.rejectReason || '—', detailOnly: true },
        { label: 'Purchase order', value: (r) => db.purchaseOrders.find((p) => p.id === r.poId)?.number ?? '—', detailOnly: true },
      ]}
      filters={[...(projectId ? [] : [{ label: 'Building', get: (r: MaterialRequest) => projectName(r.projectId) }]), { label: 'Material', get: (r) => materialName(r.materialId) }, { label: 'Priority', get: (r) => r.priority }]}
      dateOf={(r) => r.requiredDate}
      add={{ label: 'Request Materials', onClick: () => materialRequestForm(projectId) }}
      actions={[
        { label: 'Send request', icon: <Send size={15} />, variant: 'primary', show: (r) => r.status === 'Draft', onClick: (r) => void run(() => useDb.getState().update('materialRequests', r.id, { status: 'Requested' }), 'Request sent') },
        ...(eng ? [
          { label: 'Approve', icon: <Check size={15} />, variant: 'success' as const, show: (r: MaterialRequest) => r.status === 'Requested', onClick: approve },
          { label: 'Reject', icon: <X size={15} />, show: (r: MaterialRequest) => r.status === 'Requested', onClick: reject },
          { label: 'Issue from stock', icon: <Warehouse size={15} />, show: (r: MaterialRequest) => r.status === 'Approved', onClick: (r: MaterialRequest) => void run(() => issueFromStock(r.id), 'Issued from site stock') },
          { label: 'Convert to purchase order', icon: <ShoppingCart size={15} />, variant: 'primary' as const, show: (r: MaterialRequest) => r.status === 'Approved', onClick: toPO },
        ] : []),
        { label: 'Close request', icon: <PackageCheck size={15} />, show: (r) => (eng || receiver) && ['Received', 'Issued'].includes(r.status), onClick: (r) => void run(() => useDb.getState().update('materialRequests', r.id, { status: 'Closed' }), 'Request closed') },
      ]}
      detail={(r) => <FileList files={r.attachment} />}
      emptyHint="Requests do not change stock or money until goods are received or issued."
    />
  )
}

import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Banknote, FileDown, PackageCheck, Plus, Trash2, Undo2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import type { FileRef, POItem, PurchaseOrder } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { Button, IconButton, StatusBadge } from '@/components/ui'
import { Combobox, FileList, FormField } from '@/components/ui/fields'
import { Modal } from '@/components/ui/Modal'
import { askConfirm, openForm, run } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { getDb, useDb } from '@/store/db'
import { createPO, paySupplier, receiveGoods, returnToSupplier } from '@/store/actions'
import { poOutstanding, poPaid, poReceivedQty, poReceivedValue, poTotals } from '@/services/finance'
import { downloadPdf, type DocumentSpec } from '@/services/reports/export'
import { daysFromToday, fmtDate, inr, num, today, uid } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { materialOptions, projectOptions, supplierOptions } from '../forms'

export function poSpec(po: PurchaseOrder): DocumentSpec {
  const db = getDb()
  const s = db.suppliers.find((x) => x.id === po.supplierId)
  const p = db.projects.find((x) => x.id === po.projectId)
  const t = poTotals(po)
  return {
    title: `Purchase Order ${po.number}`, filename: po.number, signature: true,
    meta: [['Supplier', `${s?.company} · ${s?.phone}`], ['GSTIN', s?.gstin ?? '—'], ['Deliver to', `${p?.name}, ${p?.address}, ${p?.city}`], ['Order date', fmtDate(po.date)], ['Expected delivery', fmtDate(po.expectedDate)], ['Payment terms', s?.paymentTerms ?? '—']],
    tables: [
      { columns: ['Material', 'Unit', 'Quantity', 'Rate (₹)', 'Tax %', 'Amount (₹)'], rows: po.items.map((i) => [i.name, i.unit, i.qty, i.rate, i.taxPct, i.qty * i.rate]) },
      { columns: ['Summary', 'Amount (₹)'], rows: [['Subtotal', t.subtotal], ['Tax', t.tax], ['Delivery', po.delivery], ['Discount', -po.discount]], totals: ['Order total', t.total] },
    ],
    notes: po.notes ? [po.notes] : undefined,
  }
}

function Builder({ projectId, onClose }: { projectId?: string; onClose: () => void }) {
  const t = useT()
  const blank = (): POItem => ({ id: uid('poi'), materialId: '', name: '', unit: '', qty: 0, rate: 0, taxPct: 18 })
  const [head, setHead] = useState({ supplierId: '', projectId: projectId ?? '', expectedDate: daysFromToday(5), discount: '', delivery: '', notes: '' })
  const [items, setItems] = useState<POItem[]>([blank()])
  const [error, setError] = useState('')
  const set = (id: string, patch: Partial<POItem>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  const valid = items.filter((i) => i.materialId && i.qty > 0 && i.rate > 0)
  const totals = poTotals({ items: valid, discount: Number(head.discount) || 0, delivery: Number(head.delivery) || 0 })
  const dirty = !!head.supplierId || items.some((i) => i.materialId)
  const close = () => (dirty ? askConfirm({ title: 'Discard changes?', body: 'The purchase order has not been saved.', confirmLabel: 'Discard', danger: true, onConfirm: onClose }) : onClose())
  const save = (status: 'Draft' | 'Ordered') => {
    if (!head.supplierId || !head.projectId || !head.expectedDate) return setError('Choose a supplier, building and delivery date')
    if (!valid.length || valid.length !== items.length) return setError('Every line needs a material, quantity and rate')
    createPO({ supplierId: head.supplierId, projectId: head.projectId, expectedDate: head.expectedDate, discount: Number(head.discount) || 0, delivery: Number(head.delivery) || 0, notes: head.notes, items: valid, status })
    toast.success(t(status === 'Draft' ? 'Saved' : 'Purchase order created'))
    onClose()
  }
  return (
    <Modal open onClose={close} title="Add Purchase" variant="full" wide
      footer={<><Button onClick={() => save('Draft')}>{t('Save as draft')}</Button><Button variant="primary" onClick={() => save('Ordered')}>{t('Place order')}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Supplier" required><Combobox value={head.supplierId} options={supplierOptions()} onChange={(v) => setHead({ ...head, supplierId: v })} label={t('Supplier')} /></FormField>
        {!projectId && <FormField label="Building" required><Combobox value={head.projectId} options={projectOptions()} onChange={(v) => setHead({ ...head, projectId: v })} label={t('Building')} /></FormField>}
        <FormField label="Expected delivery" required><input type="date" className="field" value={head.expectedDate} min={today()} aria-label={t('Expected delivery')} onChange={(e) => setHead({ ...head, expectedDate: e.target.value })} /></FormField>
      </div>
      <h3 className="mt-4 mb-2 text-sm font-bold">{t('Items')}</h3>
      <ul className="space-y-2">
        {items.map((i, n) => (
          <li key={i.id} className="rounded-xl border border-line p-2.5">
            <div className="flex items-start gap-1">
              <div className="min-w-0 flex-1">
                <Combobox label={`${t('Material')} ${n + 1}`} placeholder="Select material" value={i.materialId} options={materialOptions()}
                  onChange={(v) => { const m = getDb().materials.find((x) => x.id === v)!; set(i.id, { materialId: v, name: m.name, unit: m.unit, rate: m.unitPrice, taxPct: m.category === 'Cement' ? 28 : 18 }) }} />
              </div>
              <IconButton label="Remove line" disabled={items.length === 1} onClick={() => setItems(items.filter((x) => x.id !== i.id))}><Trash2 size={16} /></IconButton>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {([['qty', `Quantity ${i.unit ? `(${i.unit})` : ''}`], ['rate', 'Rate (₹)'], ['taxPct', 'Tax %']] as const).map(([k, label]) => (
                <label key={k} className="text-xs font-semibold text-muted">{label}
                  <input type="number" min="0" step="any" inputMode="decimal" className="field mt-0.5" value={i[k] || ''} onChange={(e) => set(i.id, { [k]: Math.max(0, Number(e.target.value)) })} />
                </label>
              ))}
            </div>
            <p className="num mt-1 text-right text-sm font-semibold">{inr(i.qty * i.rate)}</p>
          </li>
        ))}
      </ul>
      <Button className="mt-2" size="sm" onClick={() => setItems([...items, blank()])}><Plus size={15} />{t('Add item')}</Button>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <FormField label="Discount (₹)"><input type="number" min="0" className="field" value={head.discount} aria-label={t('Discount (₹)')} onChange={(e) => setHead({ ...head, discount: e.target.value })} /></FormField>
        <FormField label="Delivery charges (₹)"><input type="number" min="0" className="field" value={head.delivery} aria-label={t('Delivery charges (₹)')} onChange={(e) => setHead({ ...head, delivery: e.target.value })} /></FormField>
      </div>
      <FormField label="Notes" className="mt-3"><textarea className="field" rows={2} value={head.notes} aria-label={t('Notes')} onChange={(e) => setHead({ ...head, notes: e.target.value })} /></FormField>
      <dl className="mt-3 space-y-1 rounded-xl bg-surface2 p-3 text-sm">
        <div className="flex justify-between"><dt>{t('Subtotal')}</dt><dd className="num">{inr(totals.subtotal)}</dd></div>
        <div className="flex justify-between"><dt>{t('Tax')}</dt><dd className="num">{inr(totals.tax)}</dd></div>
        <div className="flex justify-between text-base font-bold"><dt>{t('Total')}</dt><dd className="num">{inr(totals.total)}</dd></div>
      </dl>
      {error && <p role="alert" className="mt-2 text-sm font-medium text-danger">{t(error)}</p>}
    </Modal>
  )
}

export default function PurchaseOrdersPage({ projectId }: PageProps) {
  const t = useT()
  const { db, inScope, projectName } = useScope(projectId)
  const [params, setParams] = useSearchParams()
  const [building, setBuilding] = useState(false)
  const showBuilder = building || (!projectId && params.get('new') === '1')
  const closeBuilder = () => { setBuilding(false); if (params.has('new')) { params.delete('new'); setParams(params, { replace: true }) } }
  const supplier = (po: PurchaseOrder) => db.suppliers.find((s) => s.id === po.supplierId)?.company ?? '—'

  const receive = (po: PurchaseOrder) =>
    openForm({
      title: `Receive goods · ${po.number}`,
      description: 'Enter only what has actually arrived and been checked.',
      fields: po.items.filter((i) => i.qty > poReceivedQty(db, po.id, i.id)).map((i) => ({ name: i.id, label: `${i.name} — pending ${num(i.qty - poReceivedQty(db, po.id, i.id))} ${i.unit}`, type: 'number' as const, full: true })),
      initial: Object.fromEntries(po.items.map((i) => [i.id, i.qty - poReceivedQty(db, po.id, i.id)])),
      submitLabel: 'Confirm receipt',
      success: 'Stock updated and purchase cost recorded',
      onSubmit: (v) => receiveGoods(po.id, v as Record<string, number>),
    })
  const pay = (po: PurchaseOrder) =>
    openForm({
      title: `Supplier payment · ${po.number}`,
      fields: [{ name: 'amount', label: 'Amount (₹)', type: 'money', required: true, min: 1 }, { name: 'mode', label: 'Payment mode', type: 'select', options: ['Cash', 'UPI', 'Bank Transfer', 'Cheque'], required: true }, { name: 'reference', label: 'Reference' }],
      initial: { amount: Math.max(0, poOutstanding(db, po.id)) || poTotals(po).total - poPaid(db, po.id), mode: 'Bank Transfer' },
      success: 'Supplier payment recorded',
      onSubmit: (v) => paySupplier(po.id, Number(v.amount), String(v.mode), String(v.reference)),
    })
  const giveBack = (po: PurchaseOrder) =>
    openForm({
      title: `Purchase return · ${po.number}`,
      fields: [{ name: 'itemId', label: 'Material', type: 'select', options: po.items.filter((i) => poReceivedQty(db, po.id, i.id) > 0).map((i) => ({ value: i.id, label: i.name })), required: true, full: true }, { name: 'qty', label: 'Quantity returned', type: 'number', required: true, min: 0.01 }],
      success: 'Return recorded',
      onSubmit: (v) => returnToSupplier(po.id, String(v.itemId), Number(v.qty)),
    })
  const bill = (po: PurchaseOrder) =>
    openForm({ title: 'Upload supplier bill', fields: [{ name: 'files', label: 'Bill', type: 'files', required: true }], onSubmit: (v) => { useDb.getState().update('purchaseOrders', po.id, { bill: [...(po.bill ?? []), ...(v.files as FileRef[])] }) } })

  return (
    <>
      <ResourcePage<PurchaseOrder>
        embedded={!!projectId}
        title={projectId ? 'Purchases' : 'Purchase Orders'}
        rows={db.purchaseOrders.filter(inScope)}
        name={(po) => `${po.number} · ${supplier(po)}`}
        sub={(po) => `${projectName(po.projectId)} · ${po.items.map((i) => i.name).join(', ')}`}
        status={(po) => po.status}
        tabs={['Draft', 'Ordered', 'Partially Received', 'Received', 'Cancelled']}
        columns={[
          { label: 'Order date', value: (po) => po.date, kind: 'date' },
          { label: 'Expected', value: (po) => po.expectedDate, kind: 'date' },
          { label: 'Ordered value', value: (po) => poTotals(po).total, kind: 'money' },
          { label: 'Received value', value: (po) => poReceivedValue(db, po.id), kind: 'money' },
          { label: 'Paid', value: (po) => poPaid(db, po.id), kind: 'money' },
          { label: 'Payable', value: (po) => Math.max(0, poOutstanding(db, po.id)), kind: 'money' },
          { label: 'Status', value: (po) => po.status, kind: 'status' },
        ]}
        filters={[{ label: 'Supplier', get: supplier }, ...(projectId ? [] : [{ label: 'Building', get: (po: PurchaseOrder) => projectName(po.projectId) }])]}
        dateOf={(po) => po.date}
        add={{ label: 'Add Purchase', onClick: () => setBuilding(true) }}
        actions={[
          { label: 'Place order', variant: 'primary', show: (po) => po.status === 'Draft', onClick: (po) => void run(() => useDb.getState().update('purchaseOrders', po.id, { status: 'Ordered' }), 'Purchase order created') },
          { label: 'Receive goods', icon: <PackageCheck size={15} />, variant: 'success', show: (po) => ['Ordered', 'Partially Received'].includes(po.status), onClick: receive },
          { label: 'Pay supplier', icon: <Banknote size={15} />, show: (po) => !['Draft', 'Cancelled'].includes(po.status) && poPaid(db, po.id) < poTotals(po).total, onClick: pay },
          { label: 'Return', icon: <Undo2 size={15} />, show: (po) => po.items.some((i) => poReceivedQty(db, po.id, i.id) > 0), onClick: giveBack },
          { label: 'Upload bill', icon: <Upload size={15} />, onClick: bill },
          { label: 'PDF', icon: <FileDown size={15} />, onClick: (po) => void run(() => downloadPdf(poSpec(po))) },
          { label: 'Cancel order', show: (po) => ['Draft', 'Ordered'].includes(po.status), onClick: (po) => askConfirm({ title: 'Cancel purchase order?', body: 'It stays in history as cancelled.', danger: true, onConfirm: () => { useDb.getState().update('purchaseOrders', po.id, { status: 'Cancelled' }); if (po.requestId) useDb.getState().update('materialRequests', po.requestId, { status: 'Approved', poId: undefined }) } }) },
        ]}
        detail={(po) => (
          <>
            <StatusBadge status={po.status} />
            <ul className="divide-y divide-line">
              {po.items.map((i) => (
                <li key={i.id} className="py-2 text-sm">
                  <div className="flex justify-between gap-2"><span className="font-semibold">{i.name}</span><span className="num">{inr(i.qty * i.rate)}</span></div>
                  <div className="num text-xs text-muted">{t('Ordered')} {num(i.qty)} · {t('Received')} {num(poReceivedQty(db, po.id, i.id))} {i.unit} · {inr(i.rate)} + {i.taxPct}%</div>
                </li>
              ))}
            </ul>
            {db.supplierPayments.filter((p) => p.poId === po.id).map((p) => <p key={p.id} className="flex justify-between text-sm"><span>{fmtDate(p.date)} · {p.mode}</span><span className="num">{inr(p.amount)}</span></p>)}
            <FileList files={po.bill} />
          </>
        )}
      />
      {showBuilder && <Builder projectId={projectId} onClose={closeBuilder} />}
    </>
  )
}

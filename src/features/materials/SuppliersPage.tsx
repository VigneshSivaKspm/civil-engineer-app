import { useState } from 'react'
import { MessageCircle, Phone, Plus } from 'lucide-react'
import type { Supplier, SupplierQuote } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { addRecord, archiveActions, editAction } from '@/components/common/crud'
import { ExportMenu } from '@/components/common/ExportMenu'
import { Badge, Button, Card, EmptyState, PageHeader, Tabs } from '@/components/ui'
import type { Field } from '@/components/ui/SchemaForm'
import { useT } from '@/i18n'
import { poOutstanding, poReceivedValue, supplierPayable } from '@/services/finance'
import { daysFromToday, fmtDate, inr, today } from '@/utils/format'
import { useScope } from '../scope'
import { materialOptions, supplierOptions } from '../forms'
import DocumentsPage from '../work/DocumentsPage'

const fields: Field[] = [
  { name: 'name', label: 'Supplier name', required: true },
  { name: 'company', label: 'Company name', required: true },
  { name: 'phone', label: 'Mobile number', type: 'tel', required: true },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'address', label: 'Address', full: true },
  { name: 'gstin', label: 'GSTIN' },
  { name: 'categories', label: 'Material categories', required: true },
  { name: 'paymentTerms', label: 'Payment terms', required: true },
]
const quoteFields: Field[] = [
  { name: 'materialId', label: 'Material', type: 'select', options: materialOptions, required: true, full: true },
  { name: 'supplierId', label: 'Supplier', type: 'select', options: supplierOptions, required: true, full: true },
  { name: 'rate', label: 'Quoted rate (₹ per unit)', type: 'money', required: true, min: 0.01 },
  { name: 'leadDays', label: 'Delivery time (days)', type: 'number', required: true },
  { name: 'validTill', label: 'Valid until', type: 'date', required: true },
  { name: 'notes', label: 'Notes' },
]

function Compare() {
  const t = useT()
  const { db, materialName } = useScope()
  const materials = [...new Set(db.supplierQuotes.map((q) => q.materialId))]
  const [material, setMaterial] = useState(materials[0] ?? '')
  const quotes = db.supplierQuotes.filter((q) => q.materialId === material).sort((a, b) => a.rate - b.rate)
  const best = quotes.find((q) => q.validTill >= today())
  const supplier = (q: SupplierQuote) => db.suppliers.find((s) => s.id === q.supplierId)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select className="field !w-auto min-w-0 flex-1" aria-label={t('Material')} value={material} onChange={(e) => setMaterial(e.target.value)}>
          {materials.map((m) => <option key={m} value={m}>{materialName(m)}</option>)}
        </select>
        <Button variant="primary" onClick={() => addRecord('supplierQuotes', { title: 'Add supplier quotation', fields: quoteFields, initial: { materialId: material, validTill: daysFromToday(15), leadDays: 3 }, after: () => undefined })}><Plus size={16} />{t('Add quotation')}</Button>
      </div>
      {quotes.length === 0 ? <Card><EmptyState title="Nothing here yet" /></Card> : (
        <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {quotes.map((q) => (
            <li key={q.id} className={`card p-3.5 ${q.id === best?.id ? '!border-success' : ''}`}>
              <div className="flex items-start justify-between gap-2"><p className="font-semibold">{supplier(q)?.company}</p>{q.id === best?.id && <Badge tone="green">{t('Lowest')}</Badge>}{q.validTill < today() && <Badge tone="red">{t('Expired')}</Badge>}</div>
              <p className="num mt-1 text-2xl font-bold">{inr(q.rate)}</p>
              <p className="text-xs text-muted">{t('Delivery')}: {q.leadDays} {t('days')} · {t('Valid until')} {fmtDate(q.validTill)}</p>
              <p className="text-xs text-muted">{supplier(q)?.paymentTerms}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function SuppliersPage() {
  const t = useT()
  const { db } = useScope()
  const [tab, setTab] = useState<'list' | 'compare'>('list')
  const ledger = (s: Supplier) =>
    [
      ...db.purchaseOrders.filter((po) => po.supplierId === s.id && poReceivedValue(db, po.id) > 0).map((po) => ({ date: po.date, text: `Goods received · ${po.number}`, bill: poReceivedValue(db, po.id), paid: 0 })),
      ...db.supplierPayments.filter((p) => p.supplierId === s.id).map((p) => ({ date: p.date, text: `Payment · ${p.mode}`, bill: 0, paid: p.amount })),
    ].sort((a, b) => a.date.localeCompare(b.date))

  return (
    <div className="page-in">
      <PageHeader title="Suppliers" actions={tab === 'list' && <Button variant="primary" onClick={() => addRecord('suppliers', { title: 'Add supplier', fields })}><Plus size={17} />{t('Add supplier')}</Button>} />
      <Tabs className="mb-3 max-w-sm" value={tab} onChange={setTab} tabs={[{ id: 'list', label: 'Directory' }, { id: 'compare', label: 'Compare quotations' }]} />
      {tab === 'compare' ? <Compare /> : (
        <ResourcePage<Supplier>
          embedded
          title="Suppliers"
          rows={db.suppliers}
          name={(s) => s.company}
          sub={(s) => `${s.name} · ${s.phone}`}
          columns={[
            { label: 'Material categories', value: (s) => s.categories },
            { label: 'Payment terms', value: (s) => s.paymentTerms },
            { label: 'Orders', value: (s) => db.purchaseOrders.filter((p) => p.supplierId === s.id).length, kind: 'number' },
            { label: 'Outstanding amount', value: (s) => supplierPayable(db, s.id), kind: 'money' },
            { label: 'GSTIN', value: (s) => s.gstin || '—', detailOnly: true },
            { label: 'Email', value: (s) => s.email || '—', detailOnly: true },
            { label: 'Address', value: (s) => s.address || '—', detailOnly: true },
          ]}
          actions={[
            { label: 'Call', icon: <Phone size={15} />, onClick: (s) => window.open(`tel:${s.phone}`, '_self') },
            { label: 'WhatsApp', icon: <MessageCircle size={15} />, onClick: (s) => window.open(`https://wa.me/91${s.phone.replace(/\D/g, '').slice(-10)}`, '_blank', 'noopener') },
            editAction('suppliers', { title: 'Edit supplier', fields }),
            ...archiveActions('suppliers', (s) => (supplierPayable(db, s.id) > 0 ? 'This supplier still has an unpaid balance' : null)),
          ]}
          detail={(s) => (
            <>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="text-sm font-bold">{t('Supplier ledger')}</h3>
                  <ExportMenu build={() => ({ title: `Supplier ledger - ${s.company}`, filename: `ledger-${s.company}`, tables: [{ columns: ['Date', 'Particulars', 'Billed', 'Paid'], rows: ledger(s).map((l) => [fmtDate(l.date), l.text, l.bill, l.paid]), totals: ['Balance', '', ledger(s).reduce((a, l) => a + l.bill - l.paid, 0), ''] }] })} />
                </div>
                <ul className="divide-y divide-line">
                  {ledger(s).map((l, i) => (
                    <li key={i} className="flex justify-between gap-3 py-1.5 text-sm"><span className="min-w-0">{l.text}<span className="block text-xs text-muted">{fmtDate(l.date)}</span></span><span className={`num font-semibold ${l.paid ? 'text-success' : ''}`}>{l.paid ? `− ${inr(l.paid)}` : inr(l.bill)}</span></li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-1 text-sm font-bold">{t('Purchase history')}</h3>
                {db.purchaseOrders.filter((p) => p.supplierId === s.id).map((p) => <p key={p.id} className="flex justify-between text-sm"><span>{p.number} · {fmtDate(p.date)}</span><span className="num">{p.status} · {inr(poOutstanding(db, p.id))} {t('due')}</span></p>)}
              </div>
              <DocumentsPage supplierId={s.id} />
            </>
          )}
        />
      )}
    </div>
  )
}

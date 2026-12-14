import { useState } from 'react'
import { ArrowLeftRight, ClipboardCheck, Gauge } from 'lucide-react'
import { ResourcePage } from '@/components/common/ResourcePage'
import { Badge, Button, StatCard } from '@/components/ui'
import { openForm } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { recordStock } from '@/store/actions'
import { movementHistory, siteStock, type StockLevel } from '@/services/inventory'
import { sumBy } from '@/services/finance'
import { fmtDate, inr, num, today } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { stockMovementForm } from '../forms'

type Row = StockLevel & { id: string }

export default function InventoryPage({ projectId }: PageProps) {
  const t = useT()
  const { db, eng, ids, projectName, materialName } = useScope(projectId)
  const [onlyLow, setOnlyLow] = useState(() => new URLSearchParams(window.location.search).get('low') === '1')
  const all: Row[] = siteStock(db, projectId).filter((s) => ids.has(s.projectId)).map((s) => ({ ...s, id: `${s.projectId}|${s.materialId}` }))
  const rows = onlyLow ? all.filter((r) => r.low) : all
  const material = (r: Row) => db.materials.find((m) => m.id === r.materialId)!

  const setMinimum = (r: Row) =>
    openForm({
      title: 'Minimum stock level',
      fields: [{ name: 'minStock', label: `Alert when stock is at or below (${material(r).unit})`, type: 'number', required: true }],
      initial: { minStock: r.minStock },
      onSubmit: (v) => {
        const item = db.stockItems.find((s) => s.projectId === r.projectId && s.materialId === r.materialId)
        if (item) useDb.getState().update('stockItems', item.id, { minStock: Number(v.minStock) })
        else useDb.getState().add('stockItems', { projectId: r.projectId, materialId: r.materialId, minStock: Number(v.minStock) })
      },
    })
  const verify = (r: Row) =>
    openForm({
      title: 'Physical verification',
      description: `System quantity: ${num(r.available)} ${material(r).unit}`,
      fields: [{ name: 'counted', label: 'Counted quantity', type: 'number', required: true }, { name: 'note', label: 'Reason for any difference', type: 'textarea' }],
      onSubmit: (v) => {
        const difference = Math.round((Number(v.counted) - r.available) * 1000) / 1000
        if (difference !== 0) {
          if (!String(v.note).trim()) return 'Explain the difference to record an adjustment'
          const error = recordStock({ projectId: r.projectId, materialId: r.materialId, type: 'Adjustment', qty: difference, note: `Physical verification: ${v.note}` })
          if (error) return error
        }
        const item = db.stockItems.find((s) => s.projectId === r.projectId && s.materialId === r.materialId)
        if (item) useDb.getState().update('stockItems', item.id, { lastVerified: today() })
      },
    })

  return (
    <ResourcePage<Row>
      embedded={!!projectId}
      title={projectId ? 'Stock' : 'Inventory'}
      rows={rows}
      pageSize={15}
      name={(r) => materialName(r.materialId)}
      sub={(r) => (projectId ? material(r).category : projectName(r.projectId))}
      status={(r) => (r.low ? 'Low stock' : 'Ready')}
      lead={(r) => (r.low ? <span className="size-2.5 shrink-0 rounded-full bg-danger" aria-label="Low stock" /> : undefined)}
      header={
        <div className="mb-3 space-y-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {eng && <StatCard label="Inventory valuation" value={inr(sumBy(all, (r) => r.value), true)} />}
            <StatCard label="Stock lines" value={all.length} />
            <StatCard label="Low stock alerts" tone="red" value={all.filter((r) => r.low).length} />
          </div>
          {onlyLow && <p className="flex items-center gap-2"><Badge tone="red">{t('Low stock only')}</Badge><Button size="sm" variant="ghost" onClick={() => setOnlyLow(false)}>{t('Clear')}</Button></p>}
        </div>
      }
      columns={[
        { label: 'Available', value: (r) => r.available, render: (r) => <span className="num font-semibold">{num(r.available)} {material(r).unit}{r.low && <Badge tone="red" className="ml-1.5">{t('Low')}</Badge>}</span> },
        { label: 'Issued, unused', value: (r) => r.issuedPending, kind: 'number' },
        { label: 'Received', value: (r) => r.received, kind: 'number' },
        { label: 'Consumed', value: (r) => r.consumed, kind: 'number' },
        { label: 'Wastage', value: (r) => r.wasted, kind: 'number' },
        { label: 'Minimum', value: (r) => r.minStock, kind: 'number', detailOnly: true },
        ...(eng ? [{ label: 'Unit price', value: (r: Row) => r.unitPrice, kind: 'money' as const, detailOnly: true }, { label: 'Value', value: (r: Row) => r.value, kind: 'money' as const }] : []),
      ]}
      filters={[...(projectId ? [] : [{ label: 'Building', get: (r: Row) => projectName(r.projectId) }]), { label: 'Category', get: (r) => material(r).category }]}
      add={{ label: 'Stock Movement', onClick: () => stockMovementForm(projectId) }}
      actions={[
        { label: 'Record movement', icon: <ArrowLeftRight size={15} />, variant: 'primary', onClick: (r) => stockMovementForm(r.projectId, r.materialId) },
        { label: 'Verify count', icon: <ClipboardCheck size={15} />, show: () => eng, onClick: verify },
        { label: 'Set minimum', icon: <Gauge size={15} />, show: () => eng, onClick: setMinimum },
      ]}
      detail={(r) => {
        const history = movementHistory(db, r.projectId, r.materialId)
        const prices = history.filter((h) => h.unitPrice > 0)
        return (
          <>
            <div>
              <h3 className="mb-1 text-sm font-bold">{t('Stock movement history')}</h3>
              <ul className="divide-y divide-line">
                {history.map((h) => (
                  <li key={h.id} className="flex justify-between gap-3 py-1.5 text-sm">
                    <span className="min-w-0">{t(h.type)}<span className="block text-xs text-muted">{fmtDate(h.date)}{h.note ? ` · ${h.note}` : ''}</span></span>
                    <span className="num font-semibold">{num(h.qty)}</span>
                  </li>
                ))}
              </ul>
            </div>
            {eng && prices.length > 0 && (
              <div>
                <h3 className="mb-1 text-sm font-bold">{t('Unit price history')}</h3>
                {prices.map((h) => <p key={h.id} className="flex justify-between text-sm"><span>{fmtDate(h.date)}</span><span className="num">{inr(h.unitPrice)}</span></p>)}
              </div>
            )}
          </>
        )
      }}
      emptyHint="Record opening stock or receive a purchase order to start tracking."
    />
  )
}

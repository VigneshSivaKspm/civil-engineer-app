import { useState } from 'react'
import { Plus } from 'lucide-react'
import { ExportMenu } from '@/components/common/ExportMenu'
import { Button, Card, EmptyState, PageHeader } from '@/components/ui'
import { openForm } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { lineTotal } from '@/services/finance'
import { inr } from '@/utils/format'
import { useScope } from '../scope'
import { projectOptions } from '../forms'
import { LineEditor } from './LineEditor'

export default function BoqPage() {
  const t = useT()
  const { db, projectName } = useScope()
  const [id, setId] = useState(db.boqs[0]?.id ?? '')
  const boq = db.boqs.find((b) => b.id === id) ?? db.boqs[0]
  const create = () =>
    openForm({
      title: 'New BOQ',
      fields: [{ name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions(), required: true, full: true }, { name: 'title', label: 'Title', required: true, full: true }],
      initial: { title: 'Main civil works BOQ' },
      onSubmit: (v) => { setId(useDb.getState().add('boqs', { projectId: String(v.projectId), title: String(v.title), items: [] }).id) },
    })
  return (
    <div className="page-in">
      <PageHeader title="BOQ" subtitle={t('Bill of Quantities')} actions={<>
        {boq && <ExportMenu build={() => ({ title: `${boq.title} - ${projectName(boq.projectId)}`, filename: `boq-${projectName(boq.projectId)}`, signature: true, tables: [{ columns: ['No.', 'Description', 'Unit', 'Quantity', 'Rate', 'Amount'], rows: boq.items.map((i, n) => [n + 1, i.description, i.unit, i.qty, i.rate, i.qty * i.rate]), totals: ['', 'Total', '', '', '', lineTotal(boq.items)] }] })} />}
        <Button variant="primary" onClick={create}><Plus size={16} />{t('New BOQ')}</Button>
      </>} />
      {!boq ? <Card><EmptyState title="Nothing here yet" /></Card> : (
        <div className="max-w-3xl space-y-3">
          <select className="field" aria-label="BOQ" value={boq.id} onChange={(e) => setId(e.target.value)}>
            {db.boqs.map((b) => <option key={b.id} value={b.id}>{projectName(b.projectId)} · {b.title}</option>)}
          </select>
          <Card className="sticky top-16 z-10 flex items-center justify-between !py-3">
            <span className="text-sm text-muted">{boq.items.length} {t('items')}</span>
            <span className="num text-xl font-bold">{inr(lineTotal(boq.items))}</span>
          </Card>
          <LineEditor sections={['Civil', 'Electrical', 'Plumbing', 'Finishing', 'Other']} items={boq.items} onChange={(items) => useDb.getState().update('boqs', boq.id, { items })} />
        </div>
      )}
    </div>
  )
}

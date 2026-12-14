import { ClipboardPlus, MapPin, Undo2 } from 'lucide-react'
import type { Equipment } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { addRecord, archiveActions, editAction } from '@/components/common/crud'
import { Timeline } from '@/components/common/shared'
import { askConfirm, openForm } from '@/components/ui/dialogs'
import type { Field } from '@/components/ui/SchemaForm'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { log, nextNumber } from '@/store/actions'
import { currentUser } from '@/store/session'
import { fmtDate, inr, today } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { projectOptions } from '../forms'

const fields: Field[] = [
  { name: 'name', label: 'Name', required: true, full: true },
  { name: 'ownership', label: 'Ownership', type: 'select', options: ['Owned', 'Rented'], required: true },
  { name: 'status', label: 'Status', type: 'select', options: ['Available', 'In Use', 'Maintenance', 'Damaged', 'Returned'], required: true },
  { name: 'projectId', label: 'Assigned building', type: 'select', options: () => projectOptions() },
  { name: 'rentPerDay', label: 'Rent per day (₹)', type: 'money', showIf: (v) => v.ownership === 'Rented' },
  { name: 'returnDate', label: 'Return date', type: 'date', showIf: (v) => v.ownership === 'Rented' },
]

const assign = (e: Equipment) =>
  openForm({
    title: `Assign ${e.name}`,
    fields: [{ name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions(), required: true, full: true }],
    initial: { projectId: e.projectId },
    onSubmit: (v) => {
      useDb.getState().update('equipment', e.id, { projectId: String(v.projectId), status: 'In Use' })
      log('Equipment assigned', e.name, '/engineer/equipment', String(v.projectId))
    },
  })

/** A usage, fuel, maintenance, rental or damage entry. Money entries become one linked expense. */
const addLog = (e: Equipment) =>
  openForm({
    title: `Log entry - ${e.name}`,
    fields: [
      { name: 'type', label: 'Entry type', type: 'select', options: ['Usage', 'Fuel', 'Maintenance', 'Damage', 'Rental'], required: true },
      { name: 'value', label: 'Hours, litres or days', type: 'number' },
      { name: 'cost', label: 'Cost (₹)', type: 'money' },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'note', label: 'Note', full: true, required: true },
    ],
    initial: { type: 'Usage', date: today(), value: 0, cost: 0 },
    onSubmit: (v) => {
      const type = v.type as Equipment['logs'][number]['type']
      const value = Number(v.value) || 0
      const cost = Number(v.cost) || 0
      if (cost > 0 && !e.projectId) return 'Assign the equipment to a building before recording a cost'
      const state = useDb.getState()
      state.update('equipment', e.id, {
        logs: [...e.logs, { date: String(v.date), type, value, cost, note: String(v.note) }],
        usageHours: e.usageHours + (type === 'Usage' ? value : 0),
        fuelLitres: e.fuelLitres + (type === 'Fuel' ? value : 0),
        ...(type === 'Maintenance' ? { status: 'Maintenance' as const } : type === 'Damage' ? { status: 'Damaged' as const } : {}),
      })
      if (cost > 0) {
        state.add('expenses', {
          code: nextNumber('expenses', 'code', 'EXP'), title: `${type} - ${e.name}`, projectId: e.projectId,
          category: type === 'Fuel' ? 'Fuel' : type === 'Rental' ? 'Machinery Rental' : 'Equipment', amount: cost, date: String(v.date),
          paidBy: currentUser()?.name ?? '', paidTo: e.name, mode: 'Cash', taxAmount: 0, status: 'Approved', refType: 'equipment', refId: e.id,
        })
      }
    },
    success: 'Entry saved',
  })

function Logs({ e }: { e: Equipment }) {
  const t = useT()
  return (
    <div>
      <h3 className="mb-2 text-sm font-bold">{t('Usage, fuel and maintenance log')}</h3>
      <Timeline items={[...e.logs].reverse().map((l) => ({ title: `${t(l.type)} · ${fmtDate(l.date)}`, detail: [l.note, l.value ? `${l.value}` : '', l.cost ? inr(l.cost) : ''].filter(Boolean).join(' · ') }))} />
    </div>
  )
}

export default function EquipmentPage({ projectId }: PageProps) {
  const { db, inScope, projectName } = useScope(projectId)
  return (
    <ResourcePage<Equipment>
      embedded={!!projectId}
      title="Equipment"
      rows={db.equipment.filter(inScope)}
      name={(e) => e.name}
      sub={(e) => (e.projectId ? projectName(e.projectId) : 'Not assigned')}
      status={(e) => e.status}
      tabs={['Available', 'In Use', 'Maintenance', 'Damaged', 'Returned']}
      columns={[
        { label: 'Ownership', value: (e) => e.ownership },
        { label: 'Rent per day', value: (e) => e.rentPerDay, kind: 'money' },
        { label: 'Usage hours', value: (e) => e.usageHours, kind: 'number' },
        { label: 'Fuel (litres)', value: (e) => e.fuelLitres, kind: 'number' },
        { label: 'Status', value: (e) => e.status, kind: 'status' },
        { label: 'Return date', value: (e) => (e.returnDate ? fmtDate(e.returnDate) : '—'), detailOnly: true },
        { label: 'Cost recorded', value: (e) => e.logs.reduce((a, l) => a + l.cost, 0), kind: 'money', detailOnly: true },
      ]}
      filters={[{ label: 'Ownership', get: (e) => e.ownership }]}
      add={{ label: 'Add Equipment', onClick: () => addRecord('equipment', { title: 'Add Equipment', fields, initial: { ownership: 'Owned', status: projectId ? 'In Use' : 'Available', projectId, rentPerDay: 0 }, extra: () => ({ usageHours: 0, fuelLitres: 0, logs: [] }) }) }}
      actions={[
        { label: 'Log entry', icon: <ClipboardPlus size={15} />, variant: 'primary', show: (e) => e.status !== 'Returned', onClick: addLog },
        { label: 'Assign', icon: <MapPin size={15} />, show: (e) => e.status !== 'Returned', onClick: assign },
        {
          label: 'Return', icon: <Undo2 size={15} />, show: (e) => e.status !== 'Returned' && !!e.projectId,
          onClick: (e) => askConfirm({ title: e.ownership === 'Rented' ? 'Return to the rental company?' : 'Return to store?', body: e.name, success: 'Returned', onConfirm: () => useDb.getState().update('equipment', e.id, e.ownership === 'Rented' ? { status: 'Returned', returnDate: today(), projectId: undefined } : { status: 'Available', projectId: undefined }) }),
        },
        editAction('equipment', { title: 'Edit Equipment', fields }),
        ...archiveActions('equipment'),
      ]}
      detail={(e) => <Logs e={e} />}
    />
  )
}

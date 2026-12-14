import { CalendarClock, CheckCircle2, Hammer } from 'lucide-react'
import type { MaintenanceTicket } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { NoteHistory } from '@/components/common/shared'
import { askConfirm, openForm, run } from '@/components/ui/dialogs'
import { byId, getDb, useDb } from '@/store/db'
import { currentUser } from '@/store/session'
import { log, notify } from '@/store/actions'
import { fmtDate, daysFromToday, nowISO, toISODate, today } from '@/utils/format'
import { addMonths, parseISO } from 'date-fns'
import { usePaymentsHidden, useScope, type PageProps } from '../scope'
import { employeeOptions, projectOptions } from '../forms'

export function warrantyTill(projectId: string) {
  const h = getDb().handovers.find((x) => x.projectId === projectId)
  return h?.warrantyStart ? toISODate(addMonths(parseISO(h.warrantyStart), h.warrantyMonths)) : undefined
}

const step = (m: MaintenanceTicket, status: MaintenanceTicket['status'], text: string, patch: Partial<MaintenanceTicket> = {}) => {
  useDb.getState().update('maintenance', m.id, { ...patch, status, history: [...m.history, { at: nowISO(), by: currentUser()?.name ?? '', text }] })
  if (currentUser()?.role !== 'customer') notify(m.customerId, `Service ${status.toLowerCase()}`, m.title, '/customer/warranty', 'Customer')
  else notify('user-eng', `Service ${status.toLowerCase()}`, m.title, '/engineer/maintenance', 'Customer')
}

export function serviceForm(projectId?: string) {
  openForm({
    title: 'Request service',
    fields: [
      { name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions(), required: true, full: true, showIf: () => !projectId },
      { name: 'title', label: 'Title', required: true, full: true },
      { name: 'description', label: 'Description', type: 'textarea', required: true },
    ],
    submitLabel: 'Submit',
    success: 'Service ticket created',
    onSubmit: (v) => {
      const pid = projectId ?? String(v.projectId)
      const till = warrantyTill(pid)
      const free = !!till && till >= today()
      const t = useDb.getState().add('maintenance', {
        projectId: pid, customerId: byId(getDb().projects, pid)!.customerId, title: String(v.title), description: String(v.description),
        warrantyTill: till, chargeType: free ? 'Free' : 'Paid', charge: 0, status: 'Open', history: [{ at: nowISO(), by: currentUser()?.name ?? '', text: 'Ticket raised' }],
      })
      notify('user-eng', 'Service requested', t.title, '/engineer/maintenance', 'Customer')
      log('Service requested', t.title, '/engineer/maintenance', pid)
    },
  })
}

const schedule = (m: MaintenanceTicket) =>
  openForm({
    title: 'Schedule technician',
    fields: [
      { name: 'technicianId', label: 'Technician', type: 'select', options: () => employeeOptions(), required: true, full: true },
      { name: 'appointmentDate', label: 'Appointment date', type: 'date', required: true },
      { name: 'chargeType', label: 'Service type', type: 'select', options: ['Free', 'Paid'], required: true },
      { name: 'charge', label: 'Service charge (₹)', type: 'money', showIf: (v) => v.chargeType === 'Paid' },
    ],
    initial: { technicianId: m.technicianId, appointmentDate: m.appointmentDate ?? daysFromToday(2), chargeType: m.chargeType, charge: m.charge },
    success: 'Appointment scheduled',
    onSubmit: (v) => step(m, 'Scheduled', `Appointment on ${fmtDate(String(v.appointmentDate))}`, { technicianId: String(v.technicianId), appointmentDate: String(v.appointmentDate), chargeType: v.chargeType as 'Free' | 'Paid', charge: v.chargeType === 'Paid' ? Number(v.charge) : 0 }),
  })

export default function MaintenancePage({ projectId }: PageProps) {
  const { db, user, eng, inScope, projectName, employeeName } = useScope(projectId)
  const moneyHidden = usePaymentsHidden()
  const rows = db.maintenance.filter((m) => (user.role === 'customer' ? m.customerId === user.customerId : inScope(m))).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return (
    <ResourcePage<MaintenanceTicket>
      embedded={!!projectId}
      title={eng ? 'Maintenance and Warranty' : 'Warranty and Service'}
      rows={rows}
      name={(m) => m.title}
      sub={(m) => projectName(m.projectId)}
      status={(m) => m.status}
      tabs={['Open', 'Scheduled', 'In Repair', 'Resolved', 'Confirmed']}
      columns={[
        { label: 'Warranty valid till', value: (m) => (m.warrantyTill ? fmtDate(m.warrantyTill) : '—') },
        { label: 'Service type', value: (m) => m.chargeType },
        ...(moneyHidden ? [] : [{ label: 'Service charge', value: (m: MaintenanceTicket) => m.charge, kind: 'money' as const }]),
        { label: 'Status', value: (m) => m.status, kind: 'status' },
        { label: 'Technician', value: (m) => (m.technicianId ? employeeName(m.technicianId) : '—'), detailOnly: true },
        { label: 'Appointment date', value: (m) => (m.appointmentDate ? fmtDate(m.appointmentDate) : '—'), detailOnly: true },
        { label: 'Description', value: (m) => m.description, detailOnly: true },
      ]}
      add={{ label: 'Request service', onClick: () => serviceForm(projectId) }}
      actions={eng ? [
        { label: 'Schedule technician', icon: <CalendarClock size={15} />, variant: 'primary', show: (m) => m.status === 'Open' || m.status === 'Scheduled', onClick: schedule },
        { label: 'Start repair', icon: <Hammer size={15} />, show: (m) => m.status === 'Scheduled', onClick: (m) => void run(() => step(m, 'In Repair', 'Repair started'), 'Status updated') },
        { label: 'Mark resolved', icon: <CheckCircle2 size={15} />, variant: 'success', show: (m) => m.status === 'In Repair', onClick: (m) => void run(() => step(m, 'Resolved', 'Work completed'), 'Status updated') },
      ] : [
        { label: 'Confirm resolved', icon: <CheckCircle2 size={15} />, variant: 'success', show: (m) => m.status === 'Resolved', onClick: (m) => askConfirm({ title: 'Confirm the service?', body: 'Confirm that the problem has been fixed.', success: 'Thank you for confirming', onConfirm: () => step(m, 'Confirmed', 'Customer confirmed') }) },
      ]}
      detail={(m) => <NoteHistory notes={m.history} />}
    />
  )
}

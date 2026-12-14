import { useNavigate } from 'react-router-dom'
import { Building2, Calculator, Phone, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import type { Lead } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { addRecord, archiveActions, editAction } from '@/components/common/crud'
import { askConfirm } from '@/components/ui/dialogs'
import type { Field } from '@/components/ui/SchemaForm'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { convertLeadToCustomer, convertLeadToProject } from '@/store/actions'
import { LEAD_SOURCES } from '@/data/constants'
import { fmtDate, today } from '@/utils/format'
import { useScope } from '../scope'

const STATUSES = ['New', 'Site Visit', 'Follow-up', 'Quotation', 'Negotiation', 'Won', 'Lost']
const fields: Field[] = [
  { name: 'name', label: 'Full name', required: true },
  { name: 'phone', label: 'Mobile number', type: 'tel', required: true },
  { name: 'location', label: 'Location', required: true },
  { name: 'source', label: 'Source', type: 'select', options: LEAD_SOURCES, required: true },
  { name: 'requirement', label: 'Requirement', required: true, full: true },
  { name: 'budget', label: 'Budget (₹)', type: 'money' },
  { name: 'status', label: 'Status', type: 'select', options: STATUSES, required: true },
  { name: 'siteVisitDate', label: 'Site visit date', type: 'date' },
  { name: 'followUpDate', label: 'Follow-up date', type: 'date' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
]

export default function LeadsPage() {
  const t = useT()
  const navigate = useNavigate()
  const { db } = useScope()
  return (
    <ResourcePage<Lead>
      title="Leads"
      rows={db.leads}
      name={(l) => l.name}
      sub={(l) => `${l.requirement} · ${l.location}`}
      status={(l) => l.status}
      tabs={STATUSES}
      columns={[
        { label: 'Budget', value: (l) => l.budget, kind: 'money' },
        { label: 'Source', value: (l) => l.source },
        { label: 'Follow-up date', value: (l) => (l.followUpDate ? fmtDate(l.followUpDate) : '—') },
        { label: 'Status', value: (l) => l.status, kind: 'status' },
        { label: 'Mobile number', value: (l) => l.phone, detailOnly: true },
        { label: 'Site visit date', value: (l) => (l.siteVisitDate ? fmtDate(l.siteVisitDate) : '—'), detailOnly: true },
        { label: 'Notes', value: (l) => l.notes || '—', detailOnly: true },
      ]}
      filters={[{ label: 'Source', get: (l) => l.source }]}
      add={{ label: 'Add Lead', onClick: () => addRecord('leads', { title: 'Add Lead', fields, initial: { status: 'New', source: 'Referral', followUpDate: today() } }) }}
      actions={[
        { label: 'Convert to customer', icon: <UserPlus size={15} />, show: (l) => !l.customerId, onClick: (l) => { const id = convertLeadToCustomer(l.id); toast.success(t('Customer added')); navigate(`/engineer/customers/${id}`) } },
        { label: 'Prepare quotation', icon: <Calculator size={15} />, show: (l) => !!l.customerId && !l.projectId, onClick: (l) => { useDb.getState().update('leads', l.id, { status: 'Quotation' }); navigate('/engineer/quotations/new') } },
        {
          label: 'Convert to project', icon: <Building2 size={15} />, variant: 'primary', show: (l) => !l.projectId && l.status !== 'Lost',
          onClick: (l) => {
            if (!(l.budget > 0)) return void toast.error(t('Enter the lead budget before creating a project'))
            askConfirm({ title: 'Convert to project?', body: 'A new building with the default construction stages and milestones will be created.', success: 'Project created', onConfirm: () => { const id = convertLeadToProject(l.id); navigate(`/engineer/buildings/${id}`) } })
          },
        },
        { label: 'Call', icon: <Phone size={15} />, onClick: (l) => { window.location.href = `tel:${l.phone.replace(/\s/g, '')}` } },
        editAction('leads', { title: 'Edit Lead', fields }),
        ...archiveActions('leads'),
      ]}
    />
  )
}

import { CalendarCheck, CalendarClock, CheckCircle2, XCircle } from 'lucide-react'
import type { SiteVisit } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { askConfirm, openForm, run } from '@/components/ui/dialogs'
import { moveSiteVisit, requestSiteVisit } from '@/store/actions'
import { fmtDate, daysFromToday, today } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { projectOptions } from '../forms'

export function visitForm(projectId?: string) {
  openForm({
    title: 'Book a site visit',
    fields: [
      { name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions(), required: true, full: true, showIf: () => !projectId },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'time', label: 'Time', type: 'time', required: true },
      { name: 'purpose', label: 'Purpose', required: true, full: true },
    ],
    initial: { date: daysFromToday(2), time: '10:00' },
    submitLabel: 'Submit',
    success: 'Site visit requested',
    onSubmit: (v) => {
      if (String(v.date) < today()) return 'Choose a future date'
      requestSiteVisit({ projectId: projectId ?? String(v.projectId), date: String(v.date), time: String(v.time), purpose: String(v.purpose) })
    },
  })
}

const reschedule = (s: SiteVisit) =>
  openForm({
    title: 'Reschedule visit',
    fields: [{ name: 'date', label: 'Date', type: 'date', required: true }, { name: 'time', label: 'Time', type: 'time', required: true }],
    initial: { date: s.date, time: s.time },
    success: 'Visit rescheduled',
    onSubmit: (v) => {
      if (String(v.date) < today()) return 'Choose a future date'
      moveSiteVisit(s.id, 'Rescheduled', { date: String(v.date), time: String(v.time) })
    },
  })

export default function SiteVisitsPage({ projectId }: PageProps) {
  const { db, user, eng, inScope, projectName, customerName } = useScope(projectId)
  const open = (s: SiteVisit) => !['Cancelled', 'Completed'].includes(s.status)
  const rows = db.siteVisits.filter((s) => (user.role === 'customer' ? s.customerId === user.customerId : inScope(s))).sort((a, b) => b.date.localeCompare(a.date))
  return (
    <ResourcePage<SiteVisit>
      embedded={!!projectId}
      title="Site Visits"
      rows={rows}
      name={(s) => s.purpose}
      sub={(s) => `${projectName(s.projectId)}${eng ? ` · ${customerName(s.customerId)}` : ''}`}
      status={(s) => s.status}
      tabs={['Requested', 'Confirmed', 'Rescheduled', 'Completed', 'Cancelled']}
      dateOf={(s) => s.date}
      columns={[
        { label: 'Date', value: (s) => s.date, render: (s) => fmtDate(s.date), kind: 'date' },
        { label: 'Time', value: (s) => s.time },
        { label: 'Status', value: (s) => s.status, kind: 'status' },
      ]}
      add={{ label: 'Book Site Visit', onClick: () => visitForm(projectId) }}
      actions={[
        { label: 'Confirm', icon: <CalendarCheck size={15} />, variant: 'primary', show: (s) => (eng ? ['Requested', 'Rescheduled'].includes(s.status) : false), onClick: (s) => void run(() => moveSiteVisit(s.id, 'Confirmed'), 'Visit confirmed') },
        { label: 'Reschedule', icon: <CalendarClock size={15} />, show: open, onClick: reschedule },
        { label: 'Mark completed', icon: <CheckCircle2 size={15} />, variant: 'success', show: (s) => eng && s.status === 'Confirmed', onClick: (s) => void run(() => moveSiteVisit(s.id, 'Completed'), 'Status updated') },
        { label: 'Cancel visit', icon: <XCircle size={15} />, show: open, onClick: (s) => askConfirm({ title: 'Cancel this visit?', body: `${fmtDate(s.date)} ${s.time}`, danger: true, confirmLabel: 'Cancel visit', success: 'Visit cancelled', onConfirm: () => moveSiteVisit(s.id, 'Cancelled') }) },
      ]}
    />
  )
}

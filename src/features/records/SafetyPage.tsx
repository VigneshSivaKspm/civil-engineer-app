import { CheckCircle2, Play } from 'lucide-react'
import type { SafetyRecord } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { addRecord, archiveActions, editAction } from '@/components/common/crud'
import { FileList } from '@/components/ui/fields'
import { run } from '@/components/ui/dialogs'
import type { Field } from '@/components/ui/SchemaForm'
import { useDb } from '@/store/db'
import { log, notify } from '@/store/actions'
import { today } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { projectOptions } from '../forms'

const KINDS = ['Checklist', 'Equipment', 'Training', 'Incident', 'Emergency Contact', 'Corrective Action', 'Site Issue']

const fields: Field[] = [
  { name: 'kind', label: 'Type', type: 'select', options: KINDS, required: true },
  { name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions(), required: true },
  { name: 'title', label: 'Title', required: true, full: true },
  { name: 'date', label: 'Date', type: 'date', required: true },
  { name: 'severity', label: 'Severity', type: 'select', options: ['Low', 'Medium', 'High'], required: true },
  { name: 'details', label: 'Details', type: 'textarea', required: true },
  { name: 'photos', label: 'Photographs', type: 'files' },
]

/** Also used by the employee portal to report a site issue or incident. */
export function reportSafety(by: string, initial: Record<string, unknown> = {}, title = 'Report a safety issue') {
  addRecord('safety', {
    title,
    fields,
    initial: { kind: 'Incident', date: today(), severity: 'Medium', ...initial },
    extra: () => ({ status: 'Open', reportedBy: by }),
    after: (id) => {
      const r = useDb.getState().db.safety.find((x) => x.id === id)!
      if (by !== 'user-eng') notify('user-eng', `${r.kind} reported`, r.title, '/engineer/safety', 'Employees')
      log(`${r.kind} recorded`, r.title, '/engineer/safety', r.projectId)
    },
  })
}

export default function SafetyPage({ projectId }: PageProps) {
  const { db, user, eng, inScope, projectName } = useScope(projectId)
  const move = (r: SafetyRecord, status: SafetyRecord['status']) => void run(() => useDb.getState().update('safety', r.id, { status }), 'Status updated')
  return (
    <ResourcePage<SafetyRecord>
      embedded={!!projectId}
      title="Safety"
      rows={db.safety.filter(inScope).sort((a, b) => b.date.localeCompare(a.date))}
      name={(r) => r.title}
      sub={(r) => `${r.kind} · ${projectName(r.projectId)}`}
      status={(r) => r.status}
      tabs={['Open', 'In Progress', 'Closed']}
      dateOf={(r) => r.date}
      columns={[
        { label: 'Type', value: (r) => r.kind },
        { label: 'Date', value: (r) => r.date, kind: 'date' },
        { label: 'Severity', value: (r) => r.severity, kind: 'status' },
        { label: 'Status', value: (r) => r.status, kind: 'status' },
        { label: 'Details', value: (r) => r.details, detailOnly: true },
      ]}
      filters={[{ label: 'Type', get: (r) => r.kind }, { label: 'Severity', get: (r) => r.severity }, { label: 'Building', get: (r) => projectName(r.projectId) }]}
      add={{ label: eng ? 'Add safety record' : 'Report issue', onClick: () => reportSafety(user.employeeId ?? user.id, { projectId }, eng ? 'Add safety record' : 'Report a safety issue') }}
      actions={eng ? [
        { label: 'Start action', icon: <Play size={15} />, show: (r) => r.status === 'Open', onClick: (r) => move(r, 'In Progress') },
        { label: 'Close', icon: <CheckCircle2 size={15} />, variant: 'success', show: (r) => r.status !== 'Closed', onClick: (r) => move(r, 'Closed') },
        editAction('safety', { title: 'Edit safety record', fields }),
        ...archiveActions('safety'),
      ] : []}
      detail={(r) => <FileList files={r.photos} />}
    />
  )
}

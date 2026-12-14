import { CheckCircle2, Play, RotateCcw, ShieldCheck, UserCheck, Wrench } from 'lucide-react'
import type { Complaint } from '@/types'
import { ResourcePage, type Action } from '@/components/common/ResourcePage'
import { NoteHistory } from '@/components/common/shared'
import { FileList } from '@/components/ui/fields'
import { askConfirm, openForm, run } from '@/components/ui/dialogs'
import { moveComplaint, raiseComplaint } from '@/store/actions'
import { useScope, type PageProps } from '../scope'
import { employeeOptions, projectOptions } from '../forms'

export function complaintForm(projectId?: string) {
  openForm({
    title: 'Raise a complaint',
    fields: [
      { name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions(), required: true, full: true, showIf: () => !projectId },
      { name: 'title', label: 'Title', required: true, full: true },
      { name: 'area', label: 'Room or area', required: true },
      { name: 'description', label: 'Description', type: 'textarea', required: true },
      { name: 'photos', label: 'Photographs', type: 'files' },
    ],
    submitLabel: 'Submit',
    success: 'Complaint submitted',
    onSubmit: (v) => raiseComplaint({ projectId: projectId ?? String(v.projectId), title: String(v.title), area: String(v.area), description: String(v.description), photos: v.photos as never }),
  })
}

const assign = (c: Complaint) =>
  openForm({
    title: 'Assign complaint',
    fields: [{ name: 'assigneeId', label: 'Assigned employee', type: 'select', options: () => employeeOptions(), required: true, full: true }, { name: 'note', label: 'Instructions', type: 'textarea' }],
    initial: { assigneeId: c.assigneeId },
    success: 'Complaint assigned',
    onSubmit: (v) => moveComplaint(c.id, 'Assigned', String(v.note), String(v.assigneeId)),
  })
const withNote = (c: Complaint, status: Complaint['status'], title: string, required = true) =>
  openForm({
    title,
    fields: [{ name: 'note', label: 'Comments', type: 'textarea', required }],
    submitLabel: 'Submit',
    success: 'Status updated',
    onSubmit: (v) => moveComplaint(c.id, status, String(v.note)),
  })

export default function ComplaintsPage({ projectId }: PageProps) {
  const { db, user, inScope, projectName, employeeName } = useScope(projectId)
  const role = user.role
  const rows = db.complaints
    .filter((c) => (role === 'employee' ? c.assigneeId === user.employeeId : role === 'customer' ? c.customerId === user.customerId && (!projectId || c.projectId === projectId) : inScope(c)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const work: Action<Complaint>[] = [
    { label: 'Start work', icon: <Play size={15} />, variant: 'primary', show: (c) => c.status === 'Assigned', onClick: (c) => void run(() => moveComplaint(c.id, 'In Progress'), 'Status updated') },
    { label: 'Mark work done', icon: <Wrench size={15} />, variant: 'primary', show: (c) => c.status === 'In Progress', onClick: (c) => withNote(c, 'Work Done', 'Describe the work done') },
  ]
  const actions: Action<Complaint>[] =
    role === 'engineer'
      ? [
          { label: 'Assign', icon: <UserCheck size={15} />, variant: 'primary', show: (c) => ['Open', 'Reopened', 'Assigned'].includes(c.status), onClick: assign },
          ...work,
          { label: 'Verify', icon: <ShieldCheck size={15} />, variant: 'success', show: (c) => c.status === 'Work Done', onClick: (c) => askConfirm({ title: 'Verify the repair?', body: 'The customer will be asked to confirm.', success: 'Verified', onConfirm: () => moveComplaint(c.id, 'Verified') }) },
        ]
      : role === 'employee'
        ? work
        : [
            { label: 'Confirm resolved', icon: <CheckCircle2 size={15} />, variant: 'success', show: (c) => c.status === 'Verified', onClick: (c) => askConfirm({ title: 'Close this complaint?', body: 'Confirm that the problem has been fixed.', success: 'Complaint closed', onConfirm: () => moveComplaint(c.id, 'Closed') }) },
            { label: 'Reopen', icon: <RotateCcw size={15} />, show: (c) => ['Work Done', 'Verified', 'Closed'].includes(c.status), onClick: (c) => withNote(c, 'Reopened', 'Why is it not resolved?') },
          ]
  return (
    <ResourcePage<Complaint>
      embedded={!!projectId}
      title={role === 'employee' ? 'Assigned Issues' : 'Complaints'}
      rows={rows}
      name={(c) => c.title}
      sub={(c) => `${c.area} · ${projectName(c.projectId)}`}
      status={(c) => c.status}
      tabs={['Open', 'Assigned', 'In Progress', 'Work Done', 'Verified', 'Closed', 'Reopened']}
      columns={[
        { label: 'Raised on', value: (c) => c.createdAt.slice(0, 10), kind: 'date' },
        { label: 'Assigned to', value: (c) => (c.assigneeId ? employeeName(c.assigneeId) : '—') },
        { label: 'Status', value: (c) => c.status, kind: 'status' },
        { label: 'Description', value: (c) => c.description, detailOnly: true },
        { label: 'Response', value: (c) => c.response || '—', detailOnly: true },
      ]}
      filters={[{ label: 'Building', get: (c) => projectName(c.projectId) }]}
      add={role === 'employee' ? undefined : { label: 'Raise complaint', onClick: () => complaintForm(projectId) }}
      actions={actions}
      detail={(c) => <><FileList files={c.photos} /><NoteHistory notes={c.history} /></>}
      emptyHint={role === 'employee' ? 'Complaints assigned to you appear here.' : undefined}
    />
  )
}

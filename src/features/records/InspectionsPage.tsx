import { ClipboardCheck, ShieldCheck, Wrench } from 'lucide-react'
import type { Inspection } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { addRecord, archiveActions } from '@/components/common/crud'
import { FileList } from '@/components/ui/fields'
import { openForm, run } from '@/components/ui/dialogs'
import type { Field } from '@/components/ui/SchemaForm'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { createTask, log } from '@/store/actions'
import { daysFromToday, today } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { employeeOptions, projectOptions } from '../forms'

const fields: Field[] = [
  { name: 'title', label: 'Title', required: true, full: true },
  { name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions(), required: true },
  { name: 'type', label: 'Type', type: 'select', options: ['Quality', 'Safety', 'Final'], required: true },
  { name: 'date', label: 'Date', type: 'date', required: true },
  { name: 'inspector', label: 'Inspector', required: true },
  { name: 'items', label: 'Checklist (one item per line)', type: 'lines', required: true },
]

const record = (i: Inspection) =>
  openForm({
    title: `Inspection result - ${i.title}`,
    fields: [
      { name: 'passed', label: 'Items that passed', type: 'multiselect', options: i.checklist.map((c, n) => ({ value: String(n), label: c.text })) },
      { name: 'testResults', label: 'Test results', type: 'textarea' },
      { name: 'defects', label: 'Defects found', type: 'textarea' },
      { name: 'photos', label: 'Photographs', type: 'files' },
    ],
    initial: { passed: i.checklist.flatMap((c, n) => (c.done ? [String(n)] : [])), testResults: i.testResults, defects: i.defects, photos: i.photos },
    wide: true,
    onSubmit: (v) => {
      const passed = v.passed as string[]
      const checklist = i.checklist.map((c, n) => ({ ...c, done: passed.includes(String(n)) }))
      const failed = !!String(v.defects ?? '').trim() || checklist.some((c) => !c.done)
      useDb.getState().update('inspections', i.id, { checklist, testResults: String(v.testResults ?? ''), defects: String(v.defects ?? ''), photos: v.photos as never, status: failed ? 'Failed' : 'Passed' })
      log(failed ? 'Inspection failed' : 'Inspection passed', i.title, '/engineer/inspections', i.projectId)
    },
    success: 'Inspection recorded',
  })

const corrective = (i: Inspection) =>
  openForm({
    title: 'Create corrective task',
    fields: [
      { name: 'assigneeId', label: 'Assigned employee', type: 'select', options: () => employeeOptions(), required: true, full: true },
      { name: 'dueDate', label: 'Deadline', type: 'date', required: true },
    ],
    initial: { dueDate: daysFromToday(3) },
    success: 'Task assigned',
    onSubmit: (v) => {
      const task = createTask({
        projectId: i.projectId, title: `Correct: ${i.title}`, description: i.defects, assigneeId: String(v.assigneeId), teamIds: [], startDate: today(), dueDate: String(v.dueDate),
        priority: 'High', estimatedCost: 0, checklist: i.checklist.filter((c) => !c.done).map((c) => ({ text: c.text, done: false })), attachments: i.photos ?? [], customerVisible: false,
      })
      useDb.getState().update('inspections', i.id, { correctiveTaskId: task.id, status: 'In Progress' })
    },
  })

function Detail({ i }: { i: Inspection }) {
  const t = useT()
  const task = useDb((s) => s.db.tasks.find((x) => x.id === i.correctiveTaskId))
  return (
    <div className="space-y-3">
      <ul className="space-y-1">
        {i.checklist.map((c) => <li key={c.text} className="flex items-center gap-2 text-sm"><span className={c.done ? 'font-bold text-success' : 'font-bold text-muted'} aria-hidden>{c.done ? '✓' : '○'}</span><span>{c.text}</span></li>)}
      </ul>
      {task && <p className="rounded-xl bg-surface2 p-2.5 text-sm"><b>{t('Corrective task')}:</b> {task.title} · {t(task.status)}</p>}
      <FileList files={i.photos} />
    </div>
  )
}

export default function InspectionsPage({ projectId }: PageProps) {
  const { db, inScope, projectName } = useScope(projectId)
  return (
    <ResourcePage<Inspection>
      embedded={!!projectId}
      title="Quality Inspections"
      rows={db.inspections.filter(inScope).sort((a, b) => b.date.localeCompare(a.date))}
      name={(i) => i.title}
      sub={(i) => projectName(i.projectId)}
      status={(i) => i.status}
      tabs={['Scheduled', 'In Progress', 'Failed', 'Passed', 'Verified']}
      dateOf={(i) => i.date}
      columns={[
        { label: 'Date', value: (i) => i.date, kind: 'date' },
        { label: 'Type', value: (i) => i.type },
        { label: 'Inspector', value: (i) => i.inspector },
        { label: 'Checklist', value: (i) => `${i.checklist.filter((c) => c.done).length}/${i.checklist.length}` },
        { label: 'Status', value: (i) => i.status, kind: 'status' },
        { label: 'Test results', value: (i) => i.testResults || '—', detailOnly: true },
        { label: 'Defects found', value: (i) => i.defects || '—', detailOnly: true },
      ]}
      filters={[{ label: 'Type', get: (i) => i.type }, { label: 'Building', get: (i) => projectName(i.projectId) }]}
      add={{
        label: 'New inspection',
        onClick: () => addRecord('inspections', {
          title: 'New inspection', fields, initial: { projectId, type: 'Quality', date: today(), inspector: 'Aravind Kumar' },
          extra: (v) => ({ checklist: (v.items as { text: string }[]).map((x) => ({ text: typeof x === 'string' ? x : x.text, done: false })), items: undefined, status: 'Scheduled' }),
        }),
      }}
      actions={[
        { label: 'Record result', icon: <ClipboardCheck size={15} />, variant: 'primary', show: (i) => i.status !== 'Verified', onClick: record },
        { label: 'Create corrective task', icon: <Wrench size={15} />, show: (i) => i.status === 'Failed' && !i.correctiveTaskId, onClick: corrective },
        {
          label: 'Verify', icon: <ShieldCheck size={15} />, variant: 'success',
          show: (i) => i.status === 'Passed' || (i.status === 'In Progress' && db.tasks.find((t) => t.id === i.correctiveTaskId)?.status === 'Completed'),
          onClick: (i) => void run(() => useDb.getState().update('inspections', i.id, { status: 'Verified' }), 'Inspection verified'),
        },
        ...archiveActions('inspections'),
      ]}
      detail={(i) => <Detail i={i} />}
    />
  )
}

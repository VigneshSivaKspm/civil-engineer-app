import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, MessageSquare, Pause, Play, Plus, Send, Undo2 } from 'lucide-react'
import type { Task, TaskStatus } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { editAction } from '@/components/common/crud'
import { NoteHistory } from '@/components/common/shared'
import { Badge, Button, Card, EmptyState, IconButton, PageHeader, StatusBadge, Tabs } from '@/components/ui'
import { FileList } from '@/components/ui/fields'
import { askConfirm, openForm, run } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { addTaskComment, pauseTask, reviewTask, startTask, submitTask } from '@/store/actions'
import { cn, fmtDate, today } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { addTask, taskFields } from '../forms'
import { MonthGrid } from '../tools/MonthGrid'

const BOARD: TaskStatus[] = ['Assigned', 'In Progress', 'Blocked', 'Submitted for Review', 'Completed', 'Rejected']
export const isOpenTask = (t: Task) => !['Completed', 'Cancelled'].includes(t.status)
export const isOverdue = (t: Task) => isOpenTask(t) && t.dueDate < today()

export function taskActions(t: Task, eng: boolean, mine: boolean) {
  const list: { label: string; icon: React.ReactNode; variant?: 'primary' | 'success' | 'outline' | 'danger' | 'navy'; go: () => void }[] = []
  if ((mine || eng) && ['Assigned', 'Blocked', 'Rejected'].includes(t.status)) list.push({ label: 'Start', icon: <Play size={15} />, variant: 'navy', go: () => void run(() => startTask(t.id), 'Work started') })
  if ((mine || eng) && t.status === 'In Progress') {
    list.push({ label: 'Pause', icon: <Pause size={15} />, go: () => openForm({ title: 'Pause task', fields: [{ name: 'reason', label: 'Reason', type: 'textarea', required: true }], onSubmit: (v) => { pauseTask(t.id, String(v.reason)) } }) })
    list.push({ label: 'Submit for review', icon: <Send size={15} />, variant: 'primary', go: () => openForm({ title: 'Submit for review', fields: [{ name: 'note', label: 'Work details', type: 'textarea', required: true }, { name: 'photos', label: 'Work photographs', type: 'media' }], submitLabel: 'Submit', success: 'Submitted to the engineer', onSubmit: (v) => { submitTask(t.id, String(v.note), v.photos as never) } }) })
  }
  if (eng && t.status === 'Submitted for Review') {
    list.push({ label: 'Approve', icon: <Check size={15} />, variant: 'success', go: () => void run(() => reviewTask(t.id, true), 'Task approved') })
    list.push({ label: 'Request corrections', icon: <Undo2 size={15} />, go: () => openForm({ title: 'Request corrections', fields: [{ name: 'comment', label: 'What needs to change', type: 'textarea', required: true }], onSubmit: (v) => { reviewTask(t.id, false, String(v.comment)) } }) })
  }
  if (eng && isOpenTask(t)) list.push({ label: 'Cancel task', icon: null, variant: 'outline', go: () => askConfirm({ title: 'Cancel this task?', body: 'The task will be marked as cancelled and kept in history.', danger: true, onConfirm: () => useDb.getState().update('tasks', t.id, { status: 'Cancelled' }) }) })
  return list
}

export function TaskDetail({ task }: { task: Task }) {
  const t = useT()
  const [comment, setComment] = useState('')
  const toggle = (i: number) => useDb.getState().update('tasks', task.id, { checklist: task.checklist.map((c, k) => (k === i ? { ...c, done: !c.done } : c)) })
  return (
    <div className="space-y-4">
      {task.description && <p className="text-sm">{task.description}</p>}
      {task.submissionNote && <p className="rounded-xl bg-surface2 p-3 text-sm"><b>{t('Work details')}:</b> {task.submissionNote}</p>}
      {task.pauseReason && task.status === 'Blocked' && <p className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{task.pauseReason}</p>}
      <div>
        <h3 className="mb-1 text-sm font-bold">{t('Subtasks')}</h3>
        {task.checklist.map((c, i) => (
          <label key={c.text} className="flex min-h-10 items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-[#c2410c]" checked={c.done} onChange={() => toggle(i)} /><span className={cn(c.done && 'text-muted line-through')}>{c.text}</span></label>
        ))}
        <form className="mt-1 flex gap-2" onSubmit={(e) => { e.preventDefault(); const input = e.currentTarget.elements.namedItem('sub') as HTMLInputElement; if (input.value.trim()) { useDb.getState().update('tasks', task.id, { checklist: [...task.checklist, { text: input.value.trim(), done: false }] }); input.value = '' } }}>
          <input name="sub" className="field" placeholder={t('Add subtask')} aria-label={t('Add subtask')} />
          <Button type="submit" aria-label={t('Add subtask')}><Plus size={16} /></Button>
        </form>
      </div>
      <FileList files={task.attachments} />
      <div>
        <h3 className="mb-2 text-sm font-bold">{t('Comments')}</h3>
        {task.comments.map((c, i) => <p key={i} className="mb-1.5 rounded-xl bg-surface2 p-2.5 text-sm"><b>{c.by}:</b> {c.text}</p>)}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addTaskComment(task.id, comment); setComment('') }}>
          <input className="field" value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('Write a comment')} aria-label={t('Write a comment')} />
          <Button type="submit" aria-label={t('Send')} disabled={!comment.trim()}><MessageSquare size={16} /></Button>
        </form>
      </div>
      <NoteHistory notes={task.history} />
    </div>
  )
}

export default function TasksPage({ projectId }: PageProps) {
  const t = useT()
  const { db, user, eng, inScope, projectName, employeeName } = useScope(projectId)
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState<'list' | 'board' | 'calendar'>('list')
  const [day, setDay] = useState(today())
  const [month, setMonth] = useState(today().slice(0, 7))
  const [column, setColumn] = useState<TaskStatus>('Assigned')
  const supervisor = !eng && (db.settings.presets[db.employees.find((e) => e.id === user.employeeId)?.permissionPreset ?? ''] ?? []).includes('view_site_tasks')
  const rows = db.tasks.filter((x) => inScope(x) && (eng || x.assigneeId === user.employeeId || (supervisor && !!projectId)))
  const mine = (x: Task) => x.assigneeId === user.employeeId
  const selected = rows.find((x) => x.id === params.get('id'))
  const overdueOnly = params.get('overdue') === '1'
  const dueToday = params.get('due') === 'today'
  const listRows = rows.filter((x) => (!overdueOnly || isOverdue(x)) && (!dueToday || (x.dueDate === today() && isOpenTask(x))))

  const openTask = (x: Task) => {
    const next = new URLSearchParams(params)
    next.set('id', x.id)
    setParams(next, { replace: true })
    setView('list')
  }
  const moveOptions = (x: Task) => taskActions(x, eng, mine(x))

  const card = (x: Task) => (
    <div className="card p-3">
      <button type="button" className="block w-full text-left" onClick={() => openTask(x)}>
        <span className="block text-sm font-semibold break-words">{x.title}</span>
        <span className="block text-xs text-muted">{projectName(x.projectId)} · {employeeName(x.assigneeId)}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5"><StatusBadge status={x.priority} /><Badge tone={isOverdue(x) ? 'red' : 'grey'}>{fmtDate(x.dueDate)}</Badge></span>
      </button>
      {moveOptions(x).length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">{moveOptions(x).slice(0, 2).map((a) => <Button key={a.label} size="sm" variant={a.variant} onClick={a.go}>{a.icon}{t(a.label)}</Button>)}</div>
      )}
    </div>
  )

  const views = <Tabs className="mb-3 max-w-sm" value={view} onChange={setView} tabs={[{ id: 'list', label: 'List' }, { id: 'board', label: 'Board' }, { id: 'calendar', label: 'Calendar' }]} />
  const title = eng ? 'Tasks' : 'My Tasks'
  const add = eng ? { label: 'Assign Task', onClick: () => addTask(projectId) } : undefined

  if (view !== 'list') {
    return (
      <div className="page-in">
        {!projectId && <PageHeader title={title} actions={add && <Button variant="primary" onClick={add.onClick}><Plus size={17} />{t(add.label)}</Button>} />}
        {views}
        {view === 'board' ? (
          <>
            <div className="mb-3 lg:hidden">
              <Tabs value={column} onChange={setColumn} tabs={BOARD.map((s) => ({ id: s, label: s, count: rows.filter((x) => x.status === s).length }))} />
            </div>
            <div className="lg:grid lg:grid-cols-3 lg:gap-3 2xl:grid-cols-6">
              {BOARD.map((s) => {
                const items = rows.filter((x) => x.status === s)
                return (
                  <section key={s} aria-label={s} className={cn('min-w-0 rounded-2xl lg:block lg:bg-surface2 lg:p-2', s !== column && 'hidden')}>
                    <h2 className="mb-2 hidden items-center justify-between px-1 text-sm font-bold lg:flex">{t(s)} <span className="num text-muted">{items.length}</span></h2>
                    <div className="grid gap-2 sm:grid-cols-2 lg:max-h-[68dvh] lg:grid-cols-1 lg:overflow-y-auto">
                      {items.slice(0, 20).map((x) => <div key={x.id}>{card(x)}</div>)}
                      {items.length === 0 && <EmptyState title="No records found" />}
                    </div>
                  </section>
                )
              })}
            </div>
          </>
        ) : (
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Card>
              <div className="mb-2 flex items-center justify-between">
                <IconButton label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={18} /></IconButton>
                <h2 className="font-semibold">{monthTitle(month)}</h2>
                <IconButton label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={18} /></IconButton>
              </div>
              <MonthGrid month={month} selected={day} onSelect={setDay} count={(d) => rows.filter((x) => x.dueDate === d && isOpenTask(x)).length} />
            </Card>
            <div className="space-y-2">
              <h2 className="text-sm font-bold">{t('Due on')} {fmtDate(day)}</h2>
              {rows.filter((x) => x.dueDate === day).map((x) => <div key={x.id}>{card(x)}</div>)}
              {rows.every((x) => x.dueDate !== day) && <Card><EmptyState title="Nothing here yet" /></Card>}
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <ResourcePage<Task>
      embedded={!!projectId}
      title={title}
      rows={listRows}
      header={
        <>
          {views}
          {(overdueOnly || dueToday) && (
            <p className="mb-2 flex items-center gap-2 text-sm"><Badge tone="amber">{t(overdueOnly ? 'Overdue only' : 'Due today')}</Badge><Button size="sm" variant="ghost" onClick={() => setParams({}, { replace: true })}>{t('Clear')}</Button></p>
          )}
        </>
      }
      name={(x) => x.title}
      sub={(x) => `${projectName(x.projectId)}${selected ? '' : ''}`}
      status={(x) => x.status}
      tabs={['Assigned', 'In Progress', 'Blocked', 'Submitted for Review', 'Completed']}
      columns={[
        { label: 'Assigned to', value: (x) => employeeName(x.assigneeId) },
        { label: 'Deadline', value: (x) => x.dueDate, kind: 'date', render: (x) => <span className={cn(isOverdue(x) && 'font-semibold text-danger')}>{fmtDate(x.dueDate)}{isOverdue(x) ? ` · ${t('Overdue')}` : ''}</span> },
        { label: 'Priority', value: (x) => x.priority, render: (x) => <StatusBadge status={x.priority} /> },
        { label: 'Status', value: (x) => x.status, kind: 'status' },
        { label: 'Building', value: (x) => projectName(x.projectId), detailOnly: true },
        { label: 'Construction stage', value: (x) => db.stages.find((s) => s.id === x.stageId)?.title ?? '—', detailOnly: true },
        { label: 'Floor / room', value: (x) => [x.floor, x.room].filter(Boolean).join(' / '), detailOnly: true },
        { label: 'Start date', value: (x) => x.startDate, kind: 'date', detailOnly: true },
        { label: 'Estimated cost', value: (x) => x.estimatedCost, kind: 'money', detailOnly: true },
        { label: 'Team', value: (x) => x.teamIds.map(employeeName).join(', ') || '—', detailOnly: true },
        { label: 'Required materials', value: (x) => x.materials || '—', detailOnly: true },
        { label: 'Reminder', value: (x) => (x.reminder ? fmtDate(x.reminder) : '—'), detailOnly: true },
      ]}
      filters={[
        ...(projectId ? [] : [{ label: 'Building', get: (x: Task) => projectName(x.projectId) }]),
        { label: 'Employee', get: (x) => employeeName(x.assigneeId) },
        { label: 'Priority', get: (x) => x.priority },
      ]}
      dateOf={(x) => x.dueDate}
      add={add}
      actions={[
        ...(['Start', 'Pause', 'Submit for review', 'Approve', 'Request corrections', 'Cancel task'] as const).map((label) => ({
          label,
          variant: label === 'Approve' ? ('success' as const) : label === 'Submit for review' ? ('primary' as const) : ('outline' as const),
          show: (x: Task) => taskActions(x, eng, mine(x)).some((a) => a.label === label),
          onClick: (x: Task) => taskActions(x, eng, mine(x)).find((a) => a.label === label)?.go(),
        })),
        ...(eng ? [editAction('tasks', { title: 'Edit task', fields: taskFields(projectId) })] : []),
      ]}
      detail={(x) => <TaskDetail task={x} />}
    />
  )
}

export const shiftMonth = (m: string, d: number) => {
  const [y, mm] = m.split('-').map(Number)
  const x = new Date(y, mm - 1 + d, 1)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`
}
export const monthTitle = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })

import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronDown, Pencil, Plus, Send, ShieldCheck, Trash2, Scale } from 'lucide-react'
import type { Stage } from '@/types'
import { Badge, Button, Card, IconButton, KeyValues, ProgressBar, StatusBadge } from '@/components/ui'
import { FileList } from '@/components/ui/fields'
import { askConfirm, openForm, run } from '@/components/ui/dialogs'
import type { Field, Values } from '@/components/ui/SchemaForm'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { billableMilestone, publishStage, updateStage } from '@/store/actions'
import { STAGE_STATUSES } from '@/data/constants'
import { totalWeight, weightedProgress } from '@/services/progress'
import { cn, fmtDate, inr, pct } from '@/utils/format'
import { useScope } from '../scope'
import { employeeOptions, requestPaymentForm } from '../forms'

const stageFields: Field[] = [
  { name: 'title', label: 'Stage title', required: true, full: true },
  { name: 'status', label: 'Status', type: 'select', options: STAGE_STATUSES, required: true },
  { name: 'completion', label: 'Completion percentage', type: 'number', max: 100 },
  { name: 'plannedStart', label: 'Planned start', type: 'date' },
  { name: 'plannedEnd', label: 'Deadline', type: 'date' },
  { name: 'actualStart', label: 'Actual start', type: 'date' },
  { name: 'actualEnd', label: 'Actual end', type: 'date' },
  { name: 'budget', label: 'Budget (₹)', type: 'money' },
  { name: 'actualCost', label: 'Actual cost (₹)', type: 'money' },
  { name: 'materials', label: 'Materials', full: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'checklist', label: 'Checklist (one item per line)', type: 'lines' },
  { name: 'assigneeIds', label: 'Assigned team', type: 'multiselect', options: () => employeeOptions() },
  { name: 'photos', label: 'Photographs', type: 'media' },
  { name: 'inspectionNotes', label: 'Inspection notes (internal)', type: 'textarea' },
  { name: 'remarks', label: 'Customer-visible remarks', type: 'textarea' },
]

export function StageList({ projectId }: { projectId: string }) {
  const t = useT()
  const { db, eng, employeeName } = useScope(projectId)
  const stages = db.stages.filter((s) => s.projectId === projectId).sort((a, b) => a.order - b.order)
  const [openId, setOpenId] = useState<string | null>(null)
  const [filter, setFilter] = useState<'All' | 'Active' | 'Done' | 'Upcoming'>('All')
  const shown = stages.filter((s) => filter === 'All' || (filter === 'Done' ? s.completion >= 100 : filter === 'Active' ? s.completion > 0 && s.completion < 100 : s.completion === 0))

  const editStage = (s: Stage) =>
    openForm({
      title: 'Update stage',
      fields: stageFields,
      initial: s as unknown as Values,
      wide: true,
      onSubmit: (v) => {
        const error = updateStage(s.id, v as Partial<Stage>)
        if (error) return error
        if (v.status === 'Verified' && !s.verified) suggestBilling(s)
      },
    })
  const suggestBilling = (s: Stage) => {
    const m = billableMilestone(projectId, s.title)
    if (m) setTimeout(() => askConfirm({ title: 'Create payment request?', body: `"${s.title}" is verified. The milestone "${m.title}" (${m.percent}%) can now be billed.`, confirmLabel: 'Create request', onConfirm: () => { setTimeout(() => requestPaymentForm(projectId, m.id), 0) } }), 50)
  }
  const verify = (s: Stage) => run(() => updateStage(s.id, { status: 'Verified' }), 'Stage verified').then((ok) => ok && suggestBilling(s))
  const reorder = (s: Stage, dir: -1 | 1) => {
    const other = stages[stages.indexOf(s) + dir]
    if (!other) return
    useDb.getState().update('stages', s.id, { order: other.order })
    useDb.getState().update('stages', other.id, { order: s.order })
  }
  const addStage = () =>
    openForm({
      title: 'Add stage',
      description: 'A new stage starts with 0% weight. Use “Configure weights” to share the 100%.',
      fields: [{ name: 'title', label: 'Stage title', required: true, full: true }, { name: 'plannedStart', label: 'Planned start', type: 'date', required: true }, { name: 'plannedEnd', label: 'Deadline', type: 'date', required: true }, { name: 'description', label: 'Description', type: 'textarea' }],
      onSubmit: (v) => {
        useDb.getState().add('stages', { projectId, title: String(v.title), description: String(v.description), order: (stages[stages.length - 1]?.order ?? 0) + 1, plannedStart: String(v.plannedStart), plannedEnd: String(v.plannedEnd), status: 'Not Started', assigneeIds: [], budget: 0, actualCost: 0, weight: 0, completion: 0, publishedCompletion: 0, publishedStatus: 'Not Started', checklist: [], verified: false })
      },
    })
  const removeStage = (s: Stage) =>
    askConfirm({
      title: 'Remove stage?', body: 'Only unused stages can be removed. Its weight moves to the neighbouring stage so the plan stays at 100%.', confirmLabel: 'Remove', danger: true, success: 'Removed',
      onConfirm: () => {
        if (s.completion > 0) return 'Work has started on this stage, so it cannot be removed'
        const i = stages.indexOf(s)
        const neighbour = stages[i + 1] ?? stages[i - 1]
        if (neighbour) useDb.getState().update('stages', neighbour.id, { weight: Math.round((neighbour.weight + s.weight) * 100) / 100 })
        useDb.getState().remove('stages', s.id)
      },
    })
  const weights = () =>
    openForm({
      title: 'Configure weights',
      description: 'Weights must total exactly 100%.',
      wide: true,
      fields: stages.map((s) => ({ name: s.id, label: s.title, type: 'number' as const, max: 100 })),
      initial: Object.fromEntries(stages.map((s) => [s.id, s.weight])),
      onSubmit: (v) => {
        const total = totalWeight(stages.map((s) => ({ weight: Number(v[s.id]) })))
        if (total !== 100) return `Weights total ${total}%. They must total 100%.`
        stages.forEach((s) => useDb.getState().update('stages', s.id, { weight: Number(v[s.id]) }))
      },
    })
  const toggleCheck = (s: Stage, i: number) => useDb.getState().update('stages', s.id, { checklist: s.checklist.map((c, k) => (k === i ? { ...c, done: !c.done } : c)) })

  return (
    <div className="space-y-3">
      <Card className="flex flex-wrap items-center gap-3">
        <div className="min-w-48 flex-1">
          <div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{t('Overall progress')}</span><span className="num font-bold">{pct(weightedProgress(stages))}</span></div>
          <ProgressBar value={weightedProgress(stages)} />
          <p className="mt-1 text-xs text-muted">{t('Customer sees')}: {pct(weightedProgress(stages, true))} · Σ(weight × completion) ÷ 100</p>
        </div>
        {eng && (
          <div className="flex gap-2">
            <Button size="sm" onClick={weights}><Scale size={15} />{t('Configure weights')}</Button>
            <Button size="sm" variant="primary" onClick={addStage}><Plus size={15} />{t('Add stage')}</Button>
          </div>
        )}
      </Card>
      <select aria-label={t('Filter')} className="field !w-auto" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
        {['All', 'Active', 'Done', 'Upcoming'].map((f) => <option key={f} value={f}>{t(f)}</option>)}
      </select>
      <ol className="relative space-y-2.5">
        {shown.map((s) => {
          const open = openId === s.id
          const unpublished = s.completion !== s.publishedCompletion || s.status !== s.publishedStatus
          return (
            <li key={s.id} className="flex gap-2.5">
              <span className={cn('num mt-3.5 flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold', s.completion >= 100 ? 'bg-success/15 text-success' : s.completion > 0 ? 'bg-accent text-navy' : 'bg-surface2 text-muted')}>
                {s.completion >= 100 ? <Check size={15} /> : s.order}
              </span>
              <div className="card min-w-0 flex-1">
                <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : s.id)} className="w-full p-3.5 text-left">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 font-semibold break-words">{t(s.title)}</span>
                    <StatusBadge status={s.status} />
                    {eng && unpublished && <Badge tone="amber">{t('Unpublished')}</Badge>}
                    <ChevronDown size={16} className={cn('text-muted transition-transform', open && 'rotate-180')} />
                  </span>
                  <span className="mt-2 flex items-center gap-2"><ProgressBar value={s.completion} label={s.title} /><span className="num w-10 text-right text-xs font-semibold">{pct(s.completion)}</span></span>
                  <span className="mt-1 block text-xs text-muted">{fmtDate(s.plannedStart)} → {fmtDate(s.plannedEnd)} · {t('Weight')} {s.weight}%</span>
                </button>
                {open && (
                  <div className="space-y-3 border-t border-line p-3.5">
                    <p className="text-sm text-muted">{s.description}</p>
                    <KeyValues items={[['Actual start', s.actualStart ? fmtDate(s.actualStart) : ''], ['Actual end', s.actualEnd ? fmtDate(s.actualEnd) : ''], ['Budget', eng ? inr(s.budget) : ''], ['Actual cost', eng ? inr(s.actualCost) : ''], ['Assigned team', s.assigneeIds.map(employeeName).join(', ')], ['Materials', s.materials], ['Inspection notes', s.inspectionNotes], ['Customer-visible remarks', s.remarks]]} />
                    {s.checklist.length > 0 && (
                      <ul>{s.checklist.map((c, i) => (
                        <li key={c.text}><label className="flex min-h-10 items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-[#c2410c]" checked={c.done} disabled={!eng} onChange={() => toggleCheck(s, i)} />{c.text}</label></li>
                      ))}</ul>
                    )}
                    <FileList files={s.photos} />
                    {eng && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" variant="navy" onClick={() => editStage(s)}><Pencil size={14} />{t('Update')}</Button>
                        {s.completion >= 100 && !s.verified && <Button size="sm" variant="success" onClick={() => void verify(s)}><ShieldCheck size={14} />{t('Verify completion')}</Button>}
                        {unpublished && <Button size="sm" onClick={() => void run(() => publishStage(s.id), 'Published to the customer')}><Send size={14} />{t('Publish')}</Button>}
                        <IconButton label="Move up" onClick={() => reorder(s, -1)} disabled={s === stages[0]}><ArrowUp size={16} /></IconButton>
                        <IconButton label="Move down" onClick={() => reorder(s, 1)} disabled={s === stages[stages.length - 1]}><ArrowDown size={16} /></IconButton>
                        <IconButton label="Remove stage" onClick={() => removeStage(s)}><Trash2 size={16} /></IconButton>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

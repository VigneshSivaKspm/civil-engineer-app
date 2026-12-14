import { useState } from 'react'
import { Check, Plus, RefreshCcw, X } from 'lucide-react'
import type { Approval } from '@/types'
import { NoteHistory } from '@/components/common/shared'
import { Button, Card, EmptyState, PageHeader, StatusBadge, Tabs } from '@/components/ui'
import { FileList } from '@/components/ui/fields'
import { openForm, run } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { decideApproval, notify } from '@/store/actions'
import { APPROVAL_CATEGORIES } from '@/data/constants'
import { cn, inr, uid } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { projectOptions } from '../forms'

function addApproval(projectId?: string) {
  openForm({
    title: 'Ask for a design approval',
    fields: [
      { name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions(), required: true, full: true, showIf: () => !projectId },
      { name: 'category', label: 'Category', type: 'select', options: APPROVAL_CATEGORIES, required: true },
      { name: 'title', label: 'Title', required: true },
      { name: 'options', label: 'Options, one per line: name | price difference', type: 'textarea', required: true, placeholder: 'Ivory vitrified | 0' },
    ],
    submitLabel: 'Share with customer',
    success: 'Shared for approval',
    onSubmit: (v) => {
      const swatch = ['#C9A57B', '#8FA3AD', '#5B4636', '#B5654A']
      const options = String(v.options).split('\n').filter((l) => l.trim()).map((line, i) => {
        const [name, diff] = line.split('|')
        return { id: uid('opt'), name: name.trim(), description: '', priceDiff: Number(diff) || 0, swatch: swatch[i % 4] }
      })
      if (options.length < 2) return 'Give at least two options'
      const pid = projectId ?? String(v.projectId)
      const a = useDb.getState().add('approvals', { projectId: pid, category: String(v.category), title: String(v.title), options, status: 'Pending', history: [] })
      notify(useDb.getState().db.projects.find((p) => p.id === pid)!.customerId, 'Approval needed', a.title, '/customer/approvals', 'Customer')
    },
  })
}

function ApprovalCard({ a }: { a: Approval }) {
  const t = useT()
  const { eng, projectName } = useScope()
  const [picked, setPicked] = useState(a.selectedOptionId ?? '')
  const decided = a.status === 'Approved'
  const respond = (status: 'Rejected' | 'Alternatives Requested') =>
    openForm({
      title: status === 'Rejected' ? 'Reject selection' : 'Ask for alternatives',
      fields: [{ name: 'comments', label: 'Comments', type: 'textarea', required: true }, { name: 'refs', label: 'Reference images', type: 'files' }],
      submitLabel: 'Submit',
      onSubmit: (v) => decideApproval(a.id, status, undefined, String(v.comments), v.refs as never),
    })
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-muted uppercase">{t(a.category)}</p>
          <h3 className="font-semibold break-words">{a.title}</h3>
          <p className="text-xs text-muted">{projectName(a.projectId)}</p>
        </div>
        <StatusBadge status={a.status} />
      </div>
      <div role="radiogroup" aria-label={a.title} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {a.options.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={picked === o.id} disabled={eng || decided} onClick={() => setPicked(o.id)}
            className={cn('min-w-0 overflow-hidden rounded-xl border-2 text-left disabled:cursor-default', picked === o.id ? 'border-accent' : 'border-line')}>
            <span className="block h-14" style={{ background: `repeating-linear-gradient(45deg, ${o.swatch}, ${o.swatch} 14px, ${o.swatch}cc 14px, ${o.swatch}cc 28px)` }} />
            <span className="block p-2">
              <span className="flex items-start gap-1 text-[13px] leading-tight font-semibold">{picked === o.id && <Check size={14} className="shrink-0 text-success" />}<span className="min-w-0 break-words">{o.name}</span></span>
              <span className="num text-xs text-muted">{o.priceDiff === 0 ? t('No price change') : `${o.priceDiff > 0 ? '+' : ''}${inr(o.priceDiff)}`}</span>
            </span>
          </button>
        ))}
      </div>
      {a.comments && <p className="mt-2 rounded-xl bg-surface2 p-2.5 text-sm">{a.comments}</p>}
      <div className="mt-2"><FileList files={a.references} /></div>
      {!decided && !eng && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="success" disabled={!picked} onClick={() => void run(() => decideApproval(a.id, 'Approved', picked, ''), 'Selection approved')}><Check size={16} />{t('Approve')}</Button>
          <Button onClick={() => respond('Alternatives Requested')}><RefreshCcw size={16} />{t('Ask for alternatives')}</Button>
          <Button onClick={() => respond('Rejected')}><X size={16} />{t('Reject')}</Button>
        </div>
      )}
      <details className="mt-2"><summary className="min-h-9 text-xs font-semibold text-info">{t('History')} ({a.history.length})</summary><NoteHistory notes={a.history} title="" /></details>
    </Card>
  )
}

export default function ApprovalsPage({ projectId }: PageProps) {
  const t = useT()
  const { db, eng, inScope } = useScope(projectId)
  const [tab, setTab] = useState<'All' | Approval['status']>('All')
  const all = db.approvals.filter(inScope)
  const rows = all.filter((a) => tab === 'All' || a.status === tab).sort((a, b) => Number(b.status === 'Pending') - Number(a.status === 'Pending'))
  return (
    <div className="page-in">
      {!projectId && <PageHeader title="Design Approvals" actions={eng && <Button variant="primary" onClick={() => addApproval()}><Plus size={16} />{t('New approval')}</Button>} />}
      <div className="mb-3 flex flex-wrap gap-2">
        <Tabs className="min-w-0 flex-1" value={tab} onChange={setTab} tabs={(['All', 'Pending', 'Approved', 'Alternatives Requested', 'Rejected'] as const).map((id) => ({ id, label: id, count: id === 'All' ? all.length : all.filter((a) => a.status === id).length }))} />
        {projectId && eng && <Button variant="primary" onClick={() => addApproval(projectId)}><Plus size={16} />{t('New approval')}</Button>}
      </div>
      {rows.length === 0 ? <Card><EmptyState title="Nothing here yet" /></Card> : <div className="grid gap-3 xl:grid-cols-2">{rows.map((a) => <ApprovalCard key={`${a.id}-${a.status}`} a={a} />)}</div>}
    </div>
  )
}

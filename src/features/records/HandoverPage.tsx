import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarCheck, ClipboardList, FileDown, PenLine, Plus } from 'lucide-react'
import type { Handover } from '@/types'
import { Button, Card, EmptyState, KeyValues, PageHeader, ProgressBar, Section, StatusBadge } from '@/components/ui'
import { askConfirm, openForm, run } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { getDb, useDb } from '@/store/db'
import { log, notify } from '@/store/actions'
import { projectFinance, ratio } from '@/services/finance'
import { downloadPdf, type DocumentSpec } from '@/services/reports/export'
import { fmtDate, inr, nowISO, today } from '@/utils/format'
import { usePaymentsHidden, useScope, type PageProps } from '../scope'
import { warrantyTill } from './MaintenancePage'

const DEFAULT_CHECKLIST = ['All construction stages verified', 'Defects rectified', 'Final inspection passed', 'Electrical and plumbing tested', 'Site cleaned', 'Keys handed over', 'Drawings and warranty documents shared', 'Final settlement completed']

export function completionSpec(h: Handover): DocumentSpec {
  const db = getDb()
  const p = db.projects.find((x) => x.id === h.projectId)!
  const c = db.customers.find((x) => x.id === p.customerId)
  const f = projectFinance(db, p)
  const stages = db.stages.filter((s) => s.projectId === p.id).sort((a, b) => a.order - b.order)
  return {
    title: 'Project Completion Report', filename: `completion-${p.code}`, signature: true,
    meta: [['Project', `${p.name} (${p.code})`], ['Customer', c?.name ?? ''], ['Location', `${p.address}, ${p.city}`], ['Handover status', h.status], ['Warranty', h.warrantyStart ? `${fmtDate(h.warrantyStart)} to ${fmtDate(warrantyTill(p.id)!)}` : 'Not started'], ['Customer acknowledgement', h.acknowledgedAt ? fmtDate(h.acknowledgedAt.slice(0, 10)) : 'Pending']],
    tables: [
      { heading: 'Handover checklist', columns: ['Item', 'Status'], rows: h.checklist.map((x) => [x.text, x.done ? 'Done' : 'Pending']) },
      { heading: 'Construction stages', columns: ['Stage', 'Completion %', 'Status'], rows: stages.map((s) => [s.title, s.publishedCompletion, s.publishedStatus]) },
      { heading: 'Settlement', columns: ['Item', 'Amount (₹)'], rows: [['Original contract', f.original], ['Approved changes', f.changes], ['Revised contract', f.revised], ['Received', f.received]], totals: ['Balance', f.balance] },
    ],
  }
}

export default function HandoverPage({ projectId }: PageProps) {
  const t = useT()
  const { db, user, eng, projects, projectName } = useScope(projectId)
  const moneyHidden = usePaymentsHidden()
  const ids = new Set(projects.map((p) => p.id))
  const list = db.handovers.filter((h) => (projectId ? h.projectId === projectId : ids.has(h.projectId)))
  const [picked, setPicked] = useState('')
  const h = list.find((x) => x.id === picked) ?? list[0]
  const update = (patch: Partial<Handover>) => useDb.getState().update('handovers', h!.id, patch)

  const start = () => {
    const options = projects.filter((p) => (!projectId || p.id === projectId) && !db.handovers.some((x) => x.projectId === p.id)).map((p) => ({ value: p.id, label: p.name }))
    openForm({
      title: 'Prepare handover',
      fields: [{ name: 'projectId', label: 'Building', type: 'select', options, required: true, full: true }, { name: 'warrantyMonths', label: 'Warranty (months)', type: 'number', required: true, min: 1 }],
      initial: { projectId: projectId ?? '', warrantyMonths: 12 },
      onSubmit: (v) => {
        if (db.handovers.some((x) => x.projectId === v.projectId)) return 'A handover already exists for this building'
        const rec = useDb.getState().add('handovers', { projectId: String(v.projectId), warrantyMonths: Number(v.warrantyMonths), status: 'Preparing', checklist: DEFAULT_CHECKLIST.map((text) => ({ text, done: false })) })
        setPicked(rec.id)
      },
    })
  }

  if (!h) {
    return (
      <div className="page-in">
        {!projectId && <PageHeader title="Handover" />}
        <Card><EmptyState title="Handover not started" hint={eng ? 'Prepare the checklist when the building is nearing completion.' : 'Your engineer will prepare the handover near completion.'} action={eng ? <Button variant="primary" onClick={start}><Plus size={16} />{t('Prepare handover')}</Button> : undefined} /></Card>
      </div>
    )
  }
  const project = db.projects.find((p) => p.id === h.projectId)!
  const f = projectFinance(db, project)
  const done = h.checklist.filter((c) => c.done).length
  const defects = db.complaints.filter((c) => c.projectId === h.projectId && c.status !== 'Closed')
  const finals = db.inspections.filter((i) => i.projectId === h.projectId && i.type === 'Final')
  const base = eng ? '/engineer' : '/customer'
  const complete = () => {
    if (done < h.checklist.length) return 'Complete every checklist item first'
    update({ status: 'Handed Over', warrantyStart: h.warrantyStart ?? today() })
    useDb.getState().update('projects', h.projectId, { status: 'Completed' })
    notify(project.customerId, 'Handover completed', project.name, '/customer/documents', 'Customer')
    log('Building handed over', project.name, '/engineer/handover', h.projectId)
    return null
  }
  return (
    <div className="page-in space-y-3">
      {!projectId && <PageHeader title="Handover" actions={eng && <Button variant="primary" onClick={start}><Plus size={16} />{t('Prepare handover')}</Button>} />}
      {list.length > 1 && <select className="field max-w-md" aria-label={t('Building')} value={h.id} onChange={(e) => setPicked(e.target.value)}>{list.map((x) => <option key={x.id} value={x.id}>{projectName(x.projectId)}</option>)}</select>}
      <div className="grid gap-3 lg:grid-cols-2">
        <Section title="Handover checklist" action={<StatusBadge status={h.status} />}>
          <ProgressBar value={ratio(done, h.checklist.length)} label="Handover checklist" />
          <ul className="mt-2">
            {h.checklist.map((c, i) => (
              <li key={c.text}>
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input type="checkbox" className="size-5 shrink-0 accent-[#c2410c]" checked={c.done} disabled={!eng || h.status === 'Handed Over'} onChange={(e) => { const checklist = h.checklist.map((x, n) => (n === i ? { ...x, done: e.target.checked } : x)); update({ checklist, status: checklist.every((x) => x.done) ? 'Ready' : 'Preparing' }) }} />
                  {t(c.text)}
                </label>
              </li>
            ))}
          </ul>
        </Section>
        <div className="space-y-3">
          <Section title="Settlement and warranty">
            <KeyValues items={[...(moneyHidden ? [] : ([['Revised contract', inr(f.revised)], ['Received', inr(f.received)], ['Balance', inr(f.balance)]] as [string, string][])), ['Warranty (months)', h.warrantyMonths], ['Warranty start', h.warrantyStart ? fmtDate(h.warrantyStart) : '—'], ['Warranty valid till', warrantyTill(h.projectId) ? fmtDate(warrantyTill(h.projectId)!) : '—'], ['Acknowledged on', h.acknowledgedAt ? fmtDate(h.acknowledgedAt.slice(0, 10)) : '—']]} />
          </Section>
          <Section title="Defects and final inspection">
            <p className="text-sm">{t('Open complaints')}: <b>{defects.length}</b> · <Link to={`${base}/complaints`} className="font-semibold text-info">{t('View all')}</Link></p>
            {finals.map((i) => <p key={i.id} className="mt-1 flex items-center justify-between gap-2 text-sm"><span>{i.title} · {fmtDate(i.date)}</span><StatusBadge status={i.status} /></p>)}
            {eng && finals.length === 0 && (
              <Button size="sm" className="mt-2" onClick={() => void run(() => { useDb.getState().add('inspections', { projectId: h.projectId, type: 'Final', title: 'Final handover inspection', date: today(), inspector: user.name, status: 'Scheduled', checklist: ['Walls and finishes', 'Doors and windows', 'Water and drainage', 'Electrical points'].map((text) => ({ text, done: false })) }) }, 'Final inspection scheduled')}>
                <ClipboardList size={15} />{t('Schedule final inspection')}
              </Button>
            )}
          </Section>
          <Card>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void run(() => downloadPdf(completionSpec(h)))}><FileDown size={16} />{t('Completion report')}</Button>
              {eng && h.status !== 'Handed Over' && <Button variant="primary" onClick={() => askConfirm({ title: 'Complete handover?', body: 'The building will be marked completed and the warranty will start.', success: 'Handover completed', onConfirm: complete })}><CalendarCheck size={16} />{t('Complete handover')}</Button>}
              {!eng && h.status === 'Handed Over' && !h.acknowledgedAt && <Button variant="success" onClick={() => askConfirm({ title: 'Acknowledge handover?', body: 'You confirm that you have received the building and its documents.', success: 'Acknowledged', onConfirm: () => { update({ acknowledgedAt: nowISO() }); notify('user-eng', 'Handover acknowledged', project.name, '/engineer/handover', 'Customer') } })}><PenLine size={16} />{t('Acknowledge handover')}</Button>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

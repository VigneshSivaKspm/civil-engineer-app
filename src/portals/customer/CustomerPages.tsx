import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Eye, FileDown, LogOut, Pencil, Plus, Trash2 } from 'lucide-react'
import { Avatar, Button, Card, CircularProgress, EmptyState, KeyValues, Media, PageHeader, ProgressBar, Section, StatusBadge } from '@/components/ui'
import { askConfirm, openForm, run } from '@/components/ui/dialogs'
import type { Field, Values } from '@/components/ui/SchemaForm'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { useSession } from '@/store/session'
import { currentStage, weightedProgress } from '@/services/progress'
import { downloadPdf } from '@/services/reports/export'
import { fmtDate, num, pct } from '@/utils/format'
import { ReportView, reportSpec } from '@/features/work/ReportView'
import { AppearanceSettings } from '@/features/settings/SettingsPage'
import MaintenancePage from '@/features/records/MaintenancePage'
import HandoverPage from '@/features/records/HandoverPage'
import { SwitchAccount } from '@/app/SwitchAccount'
import { InstallButton } from '@/app/pwa'
import { useCustomer } from './hooks'
import { BuildingSwitcher } from './CustomerHome'

export function CustomerBuildings() {
  const t = useT()
  const navigate = useNavigate()
  const { db, view, setId } = useCustomer()
  return (
    <div className="page-in">
      <PageHeader title="My Buildings" />
      {view.projects.length === 0 ? <Card><EmptyState title="No buildings yet" /></Card> : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {view.projects.map((p) => {
            const stages = db.stages.filter((s) => s.projectId === p.id)
            const progress = weightedProgress(stages, true)
            return (
              <li key={p.id}>
                <Card className="flex h-full flex-col overflow-hidden !p-0">
                  <Media src={p.image} alt={p.name} className="aspect-[16/9] w-full object-cover" />
                  <div className="flex flex-1 flex-col gap-2 p-3.5">
                    <div className="flex items-start justify-between gap-2"><h2 className="min-w-0 font-semibold break-words">{p.name}</h2><StatusBadge status={p.status} /></div>
                    <p className="text-sm text-muted">{p.address}, {p.city}</p>
                    <div className="flex items-center gap-2"><ProgressBar value={progress} /><span className="num text-sm font-semibold">{pct(progress)}</span></div>
                    <KeyValues items={[['Building type', t(p.type)], ['Built-up area', `${num(p.builtUpArea)} ${p.areaUnit}`], ['Start date', fmtDate(p.startDate)], ['Expected completion', fmtDate(p.endDate)]]} />
                    <Button variant="primary" className="mt-auto" onClick={() => { setId(p.id); navigate('/customer/progress') }}>{t('View progress')}</Button>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function CustomerProgress() {
  const t = useT()
  const { db, view, project } = useCustomer()
  if (!project) return <Card><EmptyState title="No buildings yet" /></Card>
  const stages = db.stages.filter((s) => s.projectId === project.id).sort((a, b) => a.order - b.order)
  const progress = weightedProgress(stages, true)
  const stage = currentStage(stages, true)
  const done = view.tasks.filter((x) => x.projectId === project.id && x.status === 'Completed').slice(0, 8)
  return (
    <div className="page-in space-y-3">
      <PageHeader title="Live Progress" />
      <BuildingSwitcher />
      <Card className="flex flex-wrap items-center gap-4">
        <CircularProgress value={progress} label={t('complete')} />
        <div className="min-w-44 flex-1">
          <p className="text-sm text-muted">{t('Current stage')}</p>
          <p className="text-lg font-bold">{stage ? t(stage.title) : '—'}</p>
          <p className="text-sm text-muted">{stages.filter((s) => s.publishedCompletion >= 100).length} / {stages.length} {t('stages completed')}</p>
        </div>
      </Card>
      <Section title="Construction Stages">
        <ol className="relative ml-2 space-y-4 border-l border-line pl-5">
          {stages.map((s) => (
            <li key={s.id} className="relative">
              <span className={`absolute top-1 -left-[27px] flex size-3.5 items-center justify-center rounded-full ring-4 ring-surface ${s.publishedCompletion >= 100 ? 'bg-success text-white' : s.publishedCompletion > 0 ? 'bg-accent' : 'bg-line'}`}>{s.publishedCompletion >= 100 && <Check size={10} />}</span>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="text-sm font-semibold">{t(s.title)}</p>
                {s.publishedCompletion > 0 ? <StatusBadge status={s.publishedStatus} /> : <span className="text-xs text-muted">{fmtDate(s.plannedStart)}</span>}
              </div>
              {s.publishedCompletion > 0 && s.publishedCompletion < 100 && (
                <div className="mt-1 flex items-center gap-2"><ProgressBar value={s.publishedCompletion} label={s.title} /><span className="num text-xs">{pct(s.publishedCompletion)}</span></div>
              )}
              {s.publishedCompletion > 0 && s.remarks && <p className="text-xs text-muted">{s.remarks}</p>}
            </li>
          ))}
        </ol>
      </Section>
      {done.length > 0 && (
        <Section title="Recently completed work">
          <ul className="space-y-1.5">{done.map((x) => <li key={x.id} className="flex items-center gap-2 text-sm"><Check size={15} className="shrink-0 text-success" />{x.title}</li>)}</ul>
        </Section>
      )}
    </div>
  )
}

export function CustomerUpdates() {
  const t = useT()
  const { db, view, project } = useCustomer()
  const [limit, setLimit] = useState(8)
  const reports = view.reports.filter((r) => r.projectId === project?.id).sort((a, b) => b.date.localeCompare(a.date))
  return (
    <div className="page-in max-w-3xl space-y-3">
      <PageHeader title="Daily Updates" />
      <BuildingSwitcher />
      {reports.length === 0 && <Card><EmptyState title="No updates published yet" hint="Updates appear here as soon as your engineer publishes them." /></Card>}
      {reports.slice(0, limit).map((r) => (
        <Card key={r.id}>
          <ReportView db={db} report={r} forCustomer />
          <Button size="sm" className="mt-3" onClick={() => void run(() => downloadPdf(reportSpec(db, r, true)))}><FileDown size={14} />{t('Download PDF')}</Button>
        </Card>
      ))}
      {reports.length > limit && <Button className="w-full" onClick={() => setLimit(limit + 8)}>{t('Load more')}</Button>}
    </div>
  )
}

/** Quantities used on the owner's site. Supplier names and prices are deliberately left out. */
export function CustomerMaterials() {
  const t = useT()
  const { db, view, project } = useCustomer()
  const tx = db.stockTx.filter((x) => x.projectId === project?.id)
  const rows = [...new Set(tx.map((x) => x.materialId))].map((id) => {
    const material = db.materials.find((m) => m.id === id)!
    const total = (type: string) => tx.filter((x) => x.materialId === id && x.type === type).reduce((a, x) => a + x.qty, 0)
    return { material, received: total('Receipt') + total('Opening') + total('Customer Supplied') + total('Transfer In'), used: total('Consumption') }
  }).filter((r) => r.received > 0 || r.used > 0)
  const chosen = view.approvals.filter((a) => a.projectId === project?.id && a.status === 'Approved')
  return (
    <div className="page-in max-w-3xl space-y-3">
      <PageHeader title="Material Transparency" />
      <BuildingSwitcher />
      <Section title="Materials on your site">
        {rows.length === 0 ? <EmptyState title="Nothing here yet" /> : (
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.material.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="min-w-40 flex-1"><span className="block text-sm font-semibold">{r.material.name}</span><span className="text-xs text-muted">{[r.material.brand, r.material.grade].filter(Boolean).join(' · ') || r.material.category}</span></span>
                <span className="num text-right text-sm"><b>{num(r.used)}</b> {t('used')} <span className="text-muted">/ {num(r.received)} {r.material.unit} {t('received')}</span></span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {chosen.length > 0 && (
        <Section title="Your approved selections">
          <ul className="space-y-1.5">{chosen.map((a) => <li key={a.id} className="flex justify-between gap-2 text-sm"><span>{a.title}</span><b>{a.options.find((o) => o.id === a.selectedOptionId)?.name ?? '—'}</b></li>)}</ul>
        </Section>
      )}
    </div>
  )
}

const familyFields: Field[] = [
  { name: 'name', label: 'Full name', required: true },
  { name: 'relation', label: 'Relationship', type: 'select', options: ['Spouse', 'Son', 'Daughter', 'Parent', 'Sibling', 'Other'], required: true },
  { name: 'phone', label: 'Mobile number', type: 'tel', required: true },
  { name: 'canView', label: 'Can view building progress', type: 'checkbox' },
  { name: 'canSeePayments', label: 'Can see payment information', type: 'checkbox' },
]

export function CustomerFamily() {
  const t = useT()
  const navigate = useNavigate()
  const { db, user } = useCustomer()
  const setPreview = useSession((s) => s.setPreview)
  const members = db.family.filter((f) => f.customerId === user.customerId)
  const form = (member?: (typeof members)[number]) =>
    openForm({
      title: member ? 'Edit family member' : 'Add family member',
      fields: familyFields,
      initial: (member as unknown as Values) ?? { relation: 'Spouse', canView: true, canSeePayments: false },
      onSubmit: (v) => {
        const state = useDb.getState()
        if (member) state.update('family', member.id, v as never)
        else state.add('family', { ...v, customerId: user.customerId! } as never, user.customerId)
      },
    })
  return (
    <div className="page-in max-w-3xl space-y-3">
      <PageHeader title="Family Access" actions={<Button variant="primary" onClick={() => form()}><Plus size={16} />{t('Add family member')}</Button>} />
      <p className="text-sm text-muted">{t('Demo only: family members have no separate sign-in. Use Preview to see exactly what their permissions would show.')}</p>
      {members.length === 0 ? <Card><EmptyState title="Nothing here yet" /></Card> : members.map((m) => (
        <Card key={m.id} className="flex flex-wrap items-center gap-3">
          <Avatar name={m.name} />
          <div className="min-w-40 flex-1">
            <p className="font-semibold">{m.name}</p>
            <p className="text-xs text-muted">{t(m.relation)} · {m.phone}</p>
            <p className="text-xs">{m.canView ? t('Can view progress') : t('No access')}{m.canView && ` · ${m.canSeePayments ? t('Payments visible') : t('Payments hidden')}`}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={!m.canView} onClick={() => { setPreview(m.id); navigate('/customer') }}><Eye size={14} />{t('Preview')}</Button>
            <Button size="sm" onClick={() => form(m)}><Pencil size={14} />{t('Edit')}</Button>
            <Button size="sm" variant="ghost" onClick={() => askConfirm({ title: 'Remove family member?', body: m.name, danger: true, confirmLabel: 'Remove', onConfirm: () => useDb.getState().remove('family', m.id) })}><Trash2 size={14} />{t('Remove')}</Button>
          </div>
        </Card>
      ))}
    </div>
  )
}

export function CustomerWarranty() {
  return (
    <div className="space-y-4">
      <MaintenancePage />
      <HandoverPage />
    </div>
  )
}

export function CustomerProfile() {
  const t = useT()
  const { db, user } = useCustomer()
  const logout = useSession((s) => s.logout)
  const c = db.customers.find((x) => x.id === user.customerId)!
  return (
    <div className="page-in max-w-3xl space-y-3">
      <PageHeader title="Profile" />
      <Card>
        <div className="mb-4 flex items-center gap-3">
          <Avatar name={c.name} src={c.photo} size={60} />
          <div><p className="text-lg font-bold">{c.name}</p><p className="text-sm text-muted">{c.code} · {t('Building Owner')}</p></div>
        </div>
        <KeyValues items={[['Mobile number', c.phone], ['Email', user.email], ['Address', `${c.address}, ${c.city}`], ['District', c.district], ['PIN code', c.pin]]} />
        <Button className="mt-3" size="sm" onClick={() => openForm({ title: 'Update contact details', fields: [{ name: 'altPhone', label: 'Alternative number', type: 'tel' }, { name: 'address', label: 'Address', required: true, full: true }, { name: 'city', label: 'City', required: true }], initial: c as unknown as Values, onSubmit: (v) => useDb.getState().update('customers', c.id, v as never) })}><Pencil size={14} />{t('Edit')}</Button>
      </Card>
      <Card><AppearanceSettings /></Card>
      <Card><div className="flex flex-wrap gap-2"><InstallButton /><Button variant="danger" onClick={logout}><LogOut size={16} />{t('Logout')}</Button></div></Card>
      <Section title="Switch Demo Account"><SwitchAccount /></Section>
    </div>
  )
}

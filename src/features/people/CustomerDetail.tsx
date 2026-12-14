import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Archive, Building2, MessageSquare, Pencil, RotateCcw } from 'lucide-react'
import { Avatar, Button, Card, EmptyState, ErrorState, KeyValues, PageHeader, ProgressBar, StatCard, StatusBadge, Tabs } from '@/components/ui'
import { askConfirm, openForm } from '@/components/ui/dialogs'
import type { Values } from '@/components/ui/SchemaForm'
import { Timeline } from '@/components/common/shared'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { portfolioFinance, projectFinance } from '@/services/finance'
import { weightedProgress } from '@/services/progress'
import { fmtDate, inr, pct } from '@/utils/format'
import { useScope } from '../scope'
import { customerFields } from '../forms'
import { openDirectChat } from '../comms/chat'
import { PaymentList, RequestList } from '../finance/PaymentsPage'
import DocumentsPage from '../work/DocumentsPage'
import { ContactButtons } from './CustomersPage'

const TABS = ['Overview', 'Buildings', 'Payments', 'Payment Requests', 'Documents', 'Approvals', 'Conversations', 'Complaints', 'Activity History'] as const

export default function CustomerDetail() {
  const { id } = useParams()
  const t = useT()
  const navigate = useNavigate()
  const { db } = useScope()
  const [params] = useSearchParams()
  const initial = TABS.find((x) => x === params.get('tab')) ?? 'Overview'
  const [tab, setTab] = useState<(typeof TABS)[number]>(initial)
  const c = db.customers.find((x) => x.id === id)
  if (!c) return <ErrorState title="Customer not found" message="It may have been removed or the link is incorrect." action={<Button onClick={() => navigate('/engineer/customers')}>{t('Back')}</Button>} />

  const projects = db.projects.filter((p) => p.customerId === c.id)
  const ids = new Set(projects.map((p) => p.id))
  const f = portfolioFinance(db, projects)
  const approvals = db.approvals.filter((a) => ids.has(a.projectId))
  const complaints = db.complaints.filter((x) => x.customerId === c.id)
  const chats = db.conversations.filter((x) => x.participantIds.includes(c.id))

  const edit = () =>
    openForm({
      title: 'Edit customer',
      fields: customerFields,
      initial: c as unknown as Values,
      onSubmit: (v) => {
        if (v.pin && !/^\d{6}$/.test(String(v.pin))) return 'PIN code must have 6 digits'
        useDb.getState().update('customers', c.id, v as never)
      },
    })
  const archive = () =>
    askConfirm({
      title: 'Archive this customer?', body: 'Buildings, payments and history are kept. You can restore the customer later.', danger: true, confirmLabel: 'Archive', success: 'Archived',
      onConfirm: () => {
        if (projects.some((p) => !p.archived && p.status !== 'Completed')) return 'This customer has unfinished buildings and cannot be archived'
        if (f.outstanding > 0) return 'This customer has an outstanding balance and cannot be archived'
        useDb.getState().update('customers', c.id, { archived: true })
      },
    })

  return (
    <div className="page-in">
      <PageHeader title={c.name} subtitle={`${c.code} · ${c.city}, ${c.district}`} crumbs={[{ label: 'Customers', to: '/engineer/customers' }, { label: c.name }]}
        actions={<>
          <Button onClick={edit}><Pencil size={16} />{t('Edit')}</Button>
          {c.archived
            ? <Button onClick={() => useDb.getState().update('customers', c.id, { archived: false })}><RotateCcw size={16} />{t('Restore')}</Button>
            : <Button variant="ghost" onClick={archive}><Archive size={16} />{t('Archive')}</Button>}
        </>} />
      <Card className="mb-3">
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name={c.name} src={c.photo} size={56} />
          <div className="min-w-0 flex-1">
            <p className="num font-semibold">{c.phone}</p>
            <p className="text-sm break-all text-muted">{c.email || t('No email')}</p>
          </div>
          <ContactButtons phone={c.phone} name={c.name} />
          <Button onClick={() => navigate(`/engineer/messages?c=${openDirectChat('user-eng', c.id, c.name)}`)}><MessageSquare size={16} />{t('Message')}</Button>
        </div>
      </Card>
      <Tabs className="mb-3" value={tab} onChange={setTab} tabs={TABS.map((x) => ({ id: x, label: x }))} />

      {tab === 'Overview' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <StatCard label="Buildings" value={projects.length} />
            <StatCard label="Contract value" value={inr(f.contract, true)} />
            <StatCard label="Received" tone="green" value={inr(f.received, true)} />
            <StatCard label="Balance" tone="amber" value={inr(f.outstanding, true)} />
          </div>
          <Card>
            <KeyValues cols={3} items={[['Mobile number', c.phone], ['Alternative number', c.altPhone], ['Email', c.email], ['Company name', c.companyName], ['Customer type', c.customerType], ['Address', `${c.address}, ${c.city}`], ['District', c.district], ['State', c.state], ['PIN code', c.pin], ['Registration date', fmtDate(c.registeredOn)], ['Customer portal', c.loginAccess ? t('Enabled (demo)') : t('Not enabled')], ['Notes', c.notes]]} />
          </Card>
        </div>
      )}
      {tab === 'Buildings' && (
        <div className="space-y-3">
          <Button variant="primary" onClick={() => navigate(`/engineer/buildings/new?customer=${c.id}`)}><Building2 size={16} />{t('Add Building')}</Button>
          {projects.length === 0 ? <Card><EmptyState title="No buildings yet" /></Card> : (
            <ul className="grid gap-3 md:grid-cols-2">
              {projects.map((p) => {
                const progress = weightedProgress(db.stages.filter((s) => s.projectId === p.id))
                return (
                  <li key={p.id} className="card p-3.5">
                    <Link to={`/engineer/buildings/${p.id}`} className="block">
                      <span className="flex items-start justify-between gap-2"><b className="min-w-0 break-words">{p.name}</b><StatusBadge status={p.status} /></span>
                      <span className="text-xs text-muted">{p.city} · {inr(projectFinance(db, p).revised)}</span>
                      <span className="mt-2 flex items-center gap-2"><ProgressBar value={progress} /><span className="num text-xs font-semibold">{pct(progress)}</span></span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
      {tab === 'Payments' && <PaymentList customerId={c.id} />}
      {tab === 'Payment Requests' && <RequestList customerId={c.id} />}
      {tab === 'Documents' && <DocumentsPage customerId={c.id} />}
      {tab === 'Approvals' && (
        <Card>
          <Timeline items={approvals.map((a) => ({ title: a.title, detail: `${t(a.category)} · ${t(a.status)}`, to: '/engineer/approvals' }))} />
        </Card>
      )}
      {tab === 'Conversations' && (
        <Card>
          <Timeline items={chats.map((x) => { const last = db.messages.filter((m) => m.conversationId === x.id).at(-1); return { title: x.title, detail: last?.text, at: last?.createdAt, to: `/engineer/messages?c=${x.id}` } })} />
        </Card>
      )}
      {tab === 'Complaints' && (
        <Card><Timeline items={complaints.map((x) => ({ title: x.title, detail: `${x.area} · ${t(x.status)}`, at: x.createdAt, to: `/engineer/complaints?id=${x.id}` }))} /></Card>
      )}
      {tab === 'Activity History' && (
        <Card>
          <Timeline items={db.activity.filter((a) => (a.projectId && ids.has(a.projectId)) || a.link.includes(c.id)).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 40).map((a) => ({ title: a.action, detail: a.detail, at: a.createdAt }))} />
        </Card>
      )}
    </div>
  )
}

import { Link } from 'react-router-dom'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { ArrowLeftRight, CalendarDays, FolderOpen, Images, MapPin, MessageSquare, MessageSquareWarning, Receipt, Wrench } from 'lucide-react'
import { Button, Card, CircularProgress, EmptyState, Media, MoreLink, Section, StatusBadge } from '@/components/ui'
import { useT } from '@/i18n'
import { projectFinance, requestBalance } from '@/services/finance'
import { currentStage, weightedProgress } from '@/services/progress'
import { fmtDate, inr, today } from '@/utils/format'
import { greeting } from '@/features/dashboard/DashboardPage'
import { ContactButtons } from '@/features/people/CustomersPage'
import { useCustomer } from './hooks'

export function BuildingSwitcher() {
  const t = useT()
  const { view, project, setId } = useCustomer()
  if (view.projects.length < 2 || !project) return null
  return (
    <select className="field max-w-md" aria-label={t('Building')} value={project.id} onChange={(e) => setId(e.target.value)}>
      {view.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  )
}

export default function CustomerHome() {
  const t = useT()
  const { db, user, view, project, canSeePayments } = useCustomer()
  if (!project) return <Card><EmptyState title="No buildings yet" hint="Your engineer has not added a building to your account." /></Card>
  const stages = db.stages.filter((s) => s.projectId === project.id)
  const progress = weightedProgress(stages, true)
  const stage = currentStage(stages, true)
  const f = projectFinance(db, project)
  const open = view.requests.filter((r) => r.projectId === project.id && r.state !== 'Cancelled' && requestBalance(db, r) > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const latest = view.reports.filter((r) => r.projectId === project.id).sort((a, b) => b.date.localeCompare(a.date))[0]
  const milestone = db.milestones.filter((m) => m.projectId === project.id).sort((a, b) => a.order - b.order)
    .find((m) => { const s = stages.find((x) => x.title === m.stageTitle); return !s || s.publishedCompletion < 100 })
  const engineer = db.users.find((u) => u.role === 'engineer')!
  const remaining = differenceInCalendarDays(parseISO(project.endDate), parseISO(today()))
  const quick = [
    { to: '/customer/payments', label: 'Payments', icon: Receipt }, { to: '/customer/gallery', label: 'Gallery', icon: Images }, { to: '/customer/visits', label: 'Book Visit', icon: CalendarDays },
    { to: '/customer/changes', label: 'Request Changes', icon: ArrowLeftRight }, { to: '/customer/complaints', label: 'Complaints', icon: MessageSquareWarning }, { to: '/customer/documents', label: 'Documents', icon: FolderOpen },
    { to: '/customer/warranty', label: 'Warranty', icon: Wrench }, { to: '/customer/messages', label: 'Messages', icon: MessageSquare },
  ].filter((x) => canSeePayments || x.label !== 'Payments')

  return (
    <div className="page-in space-y-3">
      <div>
        <h1 className="text-xl font-bold break-words md:text-2xl">{t(greeting())}, {user.name.split(' ')[0]}</h1>
        <p className="text-sm text-muted">{db.settings.company.name}</p>
      </div>
      <BuildingSwitcher />
      <Card className="overflow-hidden !p-0">
        <Media src={project.image} alt={project.name} className="h-44 w-full object-cover md:h-72" />
        <div className="flex flex-wrap items-center gap-4 p-4">
          <CircularProgress value={progress} label={t('complete')} />
          <div className="min-w-44 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold break-words">{project.name}</h2><StatusBadge status={project.status} /></div>
            <p className="flex items-center gap-1 text-sm text-muted"><MapPin size={14} />{project.city}</p>
            <p className="text-sm">{t('Current stage')}: <b>{stage ? t(stage.title) : '—'}</b></p>
            <p className="text-sm">{t('Expected completion')}: <b>{fmtDate(project.endDate)}</b></p>
            {project.status !== 'Completed' && <p className="text-sm text-muted">{remaining >= 0 ? `${remaining} ${t('days left')}` : `${-remaining} ${t('days overdue')}`}</p>}
          </div>
        </div>
      </Card>

      <ul className="tile-grid grid grid-cols-4 gap-2 md:grid-cols-8">
        {quick.map((q) => (
          <li key={q.to} className="min-w-0">
            <Link to={q.to} className="card flex h-full min-h-20 flex-col items-center justify-center gap-1.5 p-1.5 text-center text-[11.5px] leading-tight font-semibold break-words">
              <q.icon size={20} className="text-accent-dark dark:text-accent" /><span className="tile-label w-full min-w-0">{t(q.label)}</span>
            </Link>
          </li>
        ))}
      </ul>

      {canSeePayments && (
        <section className="blueprint rounded-2xl p-4 text-white md:p-5" aria-label={t('Financial summary')}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
            {([['Original contract', inr(f.original)], ['Approved additional work', inr(f.changes)], ['Revised contract', inr(f.revised)], ['Paid', inr(f.received)], ['Balance', inr(f.balance)], ['Due now', inr(f.due)], ['Next payment date', open[0] ? fmtDate(open[0].dueDate) : '—'], ...(f.credit ? [['Credit with engineer', inr(f.credit)]] : [])] as [string, string][]).map(([k, v]) => (
              <div key={k} className="min-w-0"><dt className="text-xs text-white/70">{t(k)}</dt><dd className="num text-lg font-bold break-words">{v}</dd></div>
            ))}
          </dl>
          {open[0] && <Link to="/customer/payments" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-accent px-4 text-sm font-bold text-navy">{t('View payment request')} · {inr(requestBalance(db, open[0]))}</Link>}
        </section>
      )}

      <div className="grid gap-3 lg:grid-cols-3">
        <Section title="Latest update" className="lg:col-span-2" action={<MoreLink to="/customer/updates" />}>
          {!latest ? <EmptyState title="No updates published yet" /> : (
            <Link to="/customer/updates" className="block">
              <p className="text-xs text-muted">{fmtDate(latest.date)}</p>
              <p className="text-sm break-words">{latest.workDone}</p>
              {latest.photos.length > 0 && <span className="mt-2 grid grid-cols-4 gap-1.5">{latest.photos.slice(0, 4).map((p) => <Media key={p.id} src={`file:${p.id}`} alt={p.name} className="aspect-square w-full rounded-lg object-cover" />)}</span>}
            </Link>
          )}
        </Section>
        <div className="space-y-3">
          <Section title="Next milestone">
            {milestone ? <p className="text-sm font-semibold">{t(milestone.title)}{canSeePayments && <span className="num ml-2 text-muted">{milestone.percent}%</span>}<span className="block text-xs font-normal text-muted">{fmtDate(milestone.dueDate)}</span></p> : <p className="text-sm text-muted">{t('All milestones are complete')}</p>}
          </Section>
          <Section title="Your engineer">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{engineer.name}</p><p className="num text-xs text-muted">{engineer.phone}</p></div>
              <ContactButtons phone={engineer.phone} name={engineer.name} />
            </div>
            <Link to="/customer/messages"><Button className="mt-2 w-full"><MessageSquare size={15} />{t('Message')}</Button></Link>
          </Section>
        </div>
      </div>
    </div>
  )
}

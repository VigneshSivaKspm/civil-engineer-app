import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom'
import { Archive, IndianRupee, ListPlus, Pencil, RotateCcw, Users } from 'lucide-react'
import type { Project } from '@/types'
import { Avatar, Button, Card, CircularProgress, EmptyState, ErrorState, KeyValues, Media, PageHeader, Section, StatCard, StatusBadge, Tabs } from '@/components/ui'
import { askConfirm, openForm } from '@/components/ui/dialogs'
import type { Field, Values } from '@/components/ui/SchemaForm'
import { Timeline } from '@/components/common/shared'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { log } from '@/store/actions'
import { projectFinance } from '@/services/finance'
import { currentStage, weightedProgress } from '@/services/progress'
import { PROJECT_STATUSES, WEEKDAYS } from '@/data/constants'
import { daysFromToday, daysBetween, fmtDate, inr, num, today } from '@/utils/format'
import { useScope } from '../scope'
import { addExpense, addTask, buildingBasicFields, employeeOptions, requestPaymentForm } from '../forms'
import { StageList } from './StageList'
import TasksPage from '../work/TasksPage'
import AttendancePage from '../work/AttendancePage'
import DailyReportsPage from '../work/DailyReportsPage'
import GalleryPage from '../work/GalleryPage'
import DocumentsPage from '../work/DocumentsPage'
import RequestsPage from '../materials/RequestsPage'
import InventoryPage from '../materials/InventoryPage'
import PurchaseOrdersPage from '../materials/PurchaseOrdersPage'
import ExpensesPage from '../finance/ExpensesPage'
import PaymentsPage from '../finance/PaymentsPage'
import { BudgetPage } from '../finance/AccountsPage'
import ChangeOrdersPage from '../estimates/ChangeOrdersPage'
import ApprovalsPage from '../estimates/ApprovalsPage'
import ComplaintsPage from '../records/ComplaintsPage'
import HandoverPage from '../records/HandoverPage'
import InspectionsPage from '../records/InspectionsPage'
import SafetyPage from '../records/SafetyPage'
import SubcontractorsPage from '../records/SubcontractorsPage'
import EquipmentPage from '../records/EquipmentPage'

const GROUPS: { id: string; label: string; tabs: [string, string][] }[] = [
  { id: 'overview', label: 'Overview', tabs: [['overview', 'Overview'], ['timeline', 'Timeline'], ['reports', 'Reports'], ['handover', 'Handover']] },
  { id: 'work', label: 'Work', tabs: [['stages', 'Stages'], ['tasks', 'Tasks'], ['updates', 'Daily Updates'], ['gallery', 'Gallery'], ['inspections', 'Quality'], ['safety', 'Safety'], ['issues', 'Issues']] },
  { id: 'people', label: 'People', tabs: [['employees', 'Employees'], ['attendance', 'Attendance'], ['subcontractors', 'Subcontractors']] },
  { id: 'materials', label: 'Materials', tabs: [['materials', 'Material Requests'], ['stock', 'Stock'], ['purchases', 'Purchases'], ['equipment', 'Equipment']] },
  { id: 'money', label: 'Money', tabs: [['expenses', 'Expenses'], ['payments', 'Customer Payments'], ['budget', 'Budget and Profit'], ['changes', 'Change Orders']] },
  { id: 'records', label: 'Records', tabs: [['documents', 'Documents'], ['approvals', 'Approvals']] },
]

const editFields: Field[] = [
  ...buildingBasicFields,
  { name: 'status', label: 'Status', type: 'select', options: PROJECT_STATUSES, required: true },
  { name: 'address', label: 'Site address', required: true, full: true },
  { name: 'city', label: 'City', required: true },
  { name: 'district', label: 'District', required: true },
  { name: 'builtUpArea', label: 'Built-up area', type: 'number', required: true, min: 1 },
  { name: 'floors', label: 'Number of floors', type: 'number' },
  { name: 'startDate', label: 'Start date', type: 'date', required: true },
  { name: 'endDate', label: 'Expected completion date', type: 'date', required: true },
  { name: 'supervisorId', label: 'Site supervisor', type: 'select', options: () => employeeOptions() },
  { name: 'materialBudget', label: 'Material budget (₹)', type: 'money' },
  { name: 'labourBudget', label: 'Labour budget (₹)', type: 'money' },
  { name: 'machineryBudget', label: 'Machinery budget (₹)', type: 'money' },
  { name: 'otherBudget', label: 'Other budget (₹)', type: 'money' },
  { name: 'estimatedCost', label: 'Estimated final cost (₹)', type: 'money' },
  { name: 'workingDays', label: 'Working days', type: 'multiselect', options: WEEKDAYS },
]

function Overview({ project }: { project: Project }) {
  const t = useT()
  const { db, customerName, employeeName } = useScope(project.id)
  const stages = db.stages.filter((s) => s.projectId === project.id)
  const f = projectFinance(db, project)
  const stage = currentStage(stages)
  const customer = db.customers.find((c) => c.id === project.customerId)
  const left = daysBetween(today(), project.endDate)
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card className="!p-0 overflow-hidden">
          <Media src={project.image} alt={project.name} className="h-48 w-full object-cover md:h-64" />
          <div className="flex flex-wrap items-center gap-4 p-4">
            <CircularProgress value={weightedProgress(stages)} size={112} />
            <div className="min-w-40 flex-1">
              <p className="text-xs text-muted">{t('Current stage')}</p>
              <p className="font-semibold">{stage ? t(stage.title) : '—'}</p>
              <p className="mt-2 text-xs text-muted">{t('Expected completion')}</p>
              <p className="font-semibold">{fmtDate(project.endDate)}{project.status !== 'Completed' && <span className={left < 0 ? 'ml-2 text-danger' : 'ml-2 text-muted'}>{left < 0 ? `${-left} ${t('days overdue')}` : `${left} ${t('days left')}`}</span>}</p>
            </div>
          </div>
        </Card>
        <div className="grid grid-cols-2 content-start gap-2.5">
          <StatCard label="Revised contract value" value={inr(f.revised, true)} />
          <StatCard label="Received" tone="green" value={inr(f.received, true)} />
          <StatCard label="Balance" tone="amber" value={inr(f.balance, true)} />
          <StatCard label="Cost to date" value={inr(f.cost, true)} />
          <StatCard label="Currently due" tone="red" value={inr(f.due, true)} />
          <StatCard label="Gross profit" tone="green" value={inr(f.grossProfit, true)} />
        </div>
      </div>
      <Section title="Building details">
        <KeyValues cols={3} items={[
          ['Code', project.code], ['Customer', <Link key="c" to={`/engineer/customers/${project.customerId}`} className="text-info">{customerName(project.customerId)}</Link>], ['Customer mobile', customer?.phone],
          ['Building type', t(project.type)], ['Contract type', t(project.contractType)], ['Site supervisor', project.supervisorId ? employeeName(project.supervisorId) : '—'],
          ['Address', `${project.address}, ${project.city}`], ['District', project.district], ['PIN code', project.pin],
          ['Coordinates', project.lat && project.lng ? `${project.lat}, ${project.lng}` : ''], ['Land area', `${num(project.landArea)} ${project.areaUnit}`], ['Built-up area', `${num(project.builtUpArea)} ${project.areaUnit}`],
          ['Floors', project.floors], ['Rooms', project.rooms], ['Rate per sq.ft', inr(project.ratePerSqft)],
          ['Advance payment', inr(project.advance)], ['Start date', fmtDate(project.startDate)], ['Working days', project.workingDays.map((d) => t(d).slice(0, 3)).join(', ')],
          ['Description', project.description], ['Specifications', project.specifications],
        ]} />
      </Section>
    </div>
  )
}

function Team({ project }: { project: Project }) {
  const t = useT()
  const { db } = useScope(project.id)
  const team = db.employees.filter((e) => project.employeeIds.includes(e.id))
  const manage = () =>
    openForm({
      title: 'Assigned employees',
      fields: [{ name: 'employeeIds', label: 'Assigned employees', type: 'multiselect', options: () => employeeOptions() }],
      initial: { employeeIds: project.employeeIds },
      onSubmit: (v) => { useDb.getState().update('projects', project.id, { employeeIds: v.employeeIds as string[] }); log('Team updated', project.name, `/engineer/buildings/${project.id}?tab=employees`, project.id) },
    })
  return (
    <div className="space-y-2">
      <Button variant="primary" onClick={manage}><Users size={16} />{t('Manage team')}</Button>
      {team.length === 0 ? <Card><EmptyState title="No employees assigned" /></Card> : (
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {team.map((e) => (
            <li key={e.id}>
              <Link to={`/engineer/employees/${e.id}`} className="card flex items-center gap-3 p-3">
                <Avatar name={e.name} src={e.photo} />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{e.name}</span><span className="text-xs text-muted">{e.designation}</span></span>
                {project.supervisorId === e.id && <StatusBadge status="Assigned" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function ProjectDetail() {
  const { id } = useParams()
  const t = useT()
  const navigate = useNavigate()
  const { db, customerName } = useScope()
  const [params, setParams] = useSearchParams()
  const project = db.projects.find((p) => p.id === id)
  if (!project) return <ErrorState title="Building not found" message="It may have been removed or the link is incorrect." action={<Button onClick={() => navigate('/engineer/buildings')}>{t('Back')}</Button>} />

  const tab = params.get('tab') ?? 'overview'
  const group = GROUPS.find((g) => g.tabs.some(([k]) => k === tab)) ?? GROUPS[0]
  const go = (key: string) => setParams(key === 'overview' ? {} : { tab: key }, { replace: true })
  const pid = project.id

  const edit = () =>
    openForm({
      title: 'Edit building',
      description: 'Contract value changes only through approved change orders.',
      fields: editFields,
      initial: project as unknown as Values,
      wide: true,
      onSubmit: (v) => {
        if (String(v.endDate) <= String(v.startDate)) return 'Completion date must be after the start date'
        useDb.getState().update('projects', pid, { ...(v as unknown as Project), image: String(v.image) || project.image })
        log('Building updated', project.name, `/engineer/buildings/${pid}`, pid)
      },
    })

  const content: Record<string, () => React.ReactNode> = {
    overview: () => <Overview project={project} />,
    timeline: () => (
      <div className="grid gap-3 lg:grid-cols-2">
        <Section title="Planned schedule">
          <Timeline items={db.stages.filter((s) => s.projectId === pid).sort((a, b) => a.order - b.order).map((s) => ({ title: `${t(s.title)} · ${Math.round(s.completion)}%`, detail: `${fmtDate(s.plannedStart)} → ${fmtDate(s.plannedEnd)}` }))} />
        </Section>
        <Section title="Activity">
          <Timeline items={db.activity.filter((a) => a.projectId === pid).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30).map((a) => ({ title: a.action, detail: `${a.detail} · ${a.actor}`, at: a.createdAt }))} />
        </Section>
      </div>
    ),
    reports: () => (
      <Card>
        <p className="mb-3 text-sm text-muted">{t('Download project, financial, material and attendance reports for this building.')}</p>
        <Button variant="primary" onClick={() => navigate(`/engineer/reports?building=${pid}`)}>{t('Open Reports Centre')}</Button>
      </Card>
    ),
    handover: () => <HandoverPage projectId={pid} />,
    stages: () => <StageList projectId={pid} />,
    tasks: () => <TasksPage projectId={pid} />,
    updates: () => <DailyReportsPage projectId={pid} />,
    gallery: () => <GalleryPage projectId={pid} />,
    inspections: () => <InspectionsPage projectId={pid} />,
    safety: () => <SafetyPage projectId={pid} />,
    issues: () => <ComplaintsPage projectId={pid} />,
    employees: () => <Team project={project} />,
    attendance: () => <AttendancePage projectId={pid} />,
    subcontractors: () => <SubcontractorsPage projectId={pid} />,
    materials: () => <RequestsPage projectId={pid} />,
    stock: () => <InventoryPage projectId={pid} />,
    purchases: () => <PurchaseOrdersPage projectId={pid} />,
    equipment: () => <EquipmentPage projectId={pid} />,
    expenses: () => <ExpensesPage projectId={pid} />,
    payments: () => <PaymentsPage projectId={pid} />,
    budget: () => <BudgetPage projectId={pid} />,
    changes: () => <ChangeOrdersPage projectId={pid} />,
    documents: () => <DocumentsPage projectId={pid} />,
    approvals: () => <ApprovalsPage projectId={pid} />,
  }

  return (
    <div className="page-in">
      <PageHeader title={project.name} subtitle={`${project.city} · ${customerName(project.customerId)}`} crumbs={[{ label: 'Buildings', to: '/engineer/buildings' }, { label: project.name }]}
        actions={<>
          <StatusBadge status={project.status} />
          <Button size="sm" onClick={edit}><Pencil size={15} />{t('Edit')}</Button>
          <Button size="sm" onClick={() => addTask(pid)}><ListPlus size={15} />{t('Task')}</Button>
          <Button size="sm" onClick={() => addExpense(pid)}><IndianRupee size={15} />{t('Expense')}</Button>
          <Button size="sm" variant="primary" onClick={() => requestPaymentForm(pid)}><IndianRupee size={15} />{t('Request Payment')}</Button>
          {project.archived
            ? <Button size="sm" onClick={() => useDb.getState().update('projects', pid, { archived: false })}><RotateCcw size={15} />{t('Restore')}</Button>
            : <Button size="sm" variant="ghost" onClick={() => askConfirm({ title: 'Archive this building?', body: 'Its records are kept and it can be restored.', danger: true, confirmLabel: 'Archive', success: 'Archived', onConfirm: () => {
              if (project.status !== 'Completed' && project.startDate <= daysFromToday(0)) return 'Only completed or not-yet-started buildings can be archived'
              useDb.getState().update('projects', pid, { archived: true })
              navigate('/engineer/buildings')
            } })}><Archive size={15} />{t('Archive')}</Button>}
        </>} />
      <Tabs className="mb-2" value={group.id} onChange={(g) => go(GROUPS.find((x) => x.id === g)!.tabs[0][0])} tabs={GROUPS.map((g) => ({ id: g.id, label: g.label }))} />
      <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto" role="tablist" aria-label={t(group.label)}>
        {group.tabs.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => go(key)} className={`min-h-10 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold ${tab === key ? 'border-accent bg-accent/12 text-ink' : 'border-line bg-surface text-muted'}`}>
            {t(label)}
          </button>
        ))}
      </div>
      <div key={tab}>{(content[tab] ?? content.overview)()}</div>
    </div>
  )
}

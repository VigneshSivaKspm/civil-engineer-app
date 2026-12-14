import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Archive, ArrowRightLeft, MapPin, MessageSquare, Pencil, RotateCcw, TrendingUp } from 'lucide-react'
import { Avatar, Button, Card, EmptyState, ErrorState, KeyValues, PageHeader, Section, StatCard, StatusBadge, Tabs } from '@/components/ui'
import { askConfirm, openForm } from '@/components/ui/dialogs'
import type { Values } from '@/components/ui/SchemaForm'
import { Timeline } from '@/components/common/shared'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { log, notify } from '@/store/actions'
import { advanceBalance } from '@/services/payroll'
import { payrollNet, payrollOutstanding, sumBy } from '@/services/finance'
import { approvedOvertime, payableDays } from '@/services/attendance'
import { PERMISSION_LABELS, type Permission } from '@/data/constants'
import { fmtDate, fmtMonth, inr, pct, today } from '@/utils/format'
import { useScope } from '../scope'
import { employeeFields, projectOptions, addTask } from '../forms'
import { openDirectChat } from '../comms/chat'
import DocumentsPage from '../work/DocumentsPage'
import { AdvanceList } from '../work/PayrollPage'
import { isOpenTask, isOverdue } from '../work/TasksPage'
import { ContactButtons } from './CustomersPage'

const TABS = ['Overview', 'Sites', 'Salary', 'Attendance', 'Tasks', 'Leave and Advances', 'Expenses', 'Documents', 'Performance'] as const

export default function EmployeeDetail() {
  const { id } = useParams()
  const t = useT()
  const navigate = useNavigate()
  const { db, projectName } = useScope()
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview')
  const e = db.employees.find((x) => x.id === id)
  if (!e) return <ErrorState title="Employee not found" message="It may have been removed or the link is incorrect." action={<Button onClick={() => navigate('/engineer/employees')}>{t('Back')}</Button>} />

  const update = useDb.getState().update
  const sites = db.projects.filter((p) => p.employeeIds.includes(e.id))
  const tasks = db.tasks.filter((x) => x.assigneeId === e.id).sort((a, b) => b.dueDate.localeCompare(a.dueDate))
  const month = today().slice(0, 7)
  const attendance = db.attendance.filter((a) => a.employeeId === e.id).sort((a, b) => b.date.localeCompare(a.date))
  const thisMonth = attendance.filter((a) => a.date.startsWith(month))
  const payrolls = db.payrolls.filter((p) => p.employeeId === e.id).sort((a, b) => b.month.localeCompare(a.month))
  const done = tasks.filter((x) => x.status === 'Completed').length
  const decided = tasks.filter((x) => x.status !== 'Cancelled').length
  const marked = thisMonth.filter((a) => a.status !== 'Weekly Holiday')

  const edit = () => openForm({ title: 'Edit employee', fields: employeeFields, initial: e as unknown as Values, onSubmit: (v) => { update('employees', e.id, v as never) } })
  const assign = (from?: string) =>
    openForm({
      title: from ? 'Transfer to another site' : 'Assign to site',
      fields: [{ name: 'projectId', label: 'Building', type: 'select', required: true, full: true, options: () => projectOptions().filter((o) => !sites.some((s) => s.id === o.value)) }],
      onSubmit: (v) => {
        const target = db.projects.find((p) => p.id === v.projectId)!
        if (from) {
          const source = db.projects.find((p) => p.id === from)!
          update('projects', source.id, { employeeIds: source.employeeIds.filter((x) => x !== e.id), ...(source.supervisorId === e.id ? { supervisorId: undefined } : {}) })
        }
        update('projects', target.id, { employeeIds: [...target.employeeIds, e.id] })
        notify(e.id, 'Site assigned', target.name, '/employee/buildings', 'Employees')
        log(from ? 'Employee transferred' : 'Employee assigned', `${e.name} → ${target.name}`, `/engineer/employees/${e.id}`, target.id)
      },
    })
  const increment = () =>
    openForm({
      title: 'Salary increment',
      description: `Current: ${inr(e.salaryAmount)} / ${e.salaryType}`,
      fields: [{ name: 'amount', label: 'New salary amount (₹)', type: 'money', required: true, min: 1 }, { name: 'date', label: 'Effective date', type: 'date', required: true }, { name: 'note', label: 'Reason', full: true, required: true }],
      initial: { date: today() },
      success: 'Salary updated',
      onSubmit: (v) => {
        update('employees', e.id, { salaryAmount: Number(v.amount), salaryHistory: [...e.salaryHistory, { date: String(v.date), amount: Number(v.amount), note: String(v.note) }] })
        log('Salary revised', e.name, `/engineer/employees/${e.id}`)
      },
    })
  const archive = () =>
    askConfirm({
      title: 'Archive this employee?', body: 'Attendance, salary and task history are kept.', danger: true, confirmLabel: 'Archive', success: 'Archived',
      onConfirm: () => {
        if (tasks.some(isOpenTask)) return 'Reassign or close the open tasks first'
        if (payrolls.some((p) => p.status === 'Approved' && payrollOutstanding(useDb.getState().db, p) > 0)) return 'Settle the outstanding salary first'
        update('employees', e.id, { archived: true, status: 'Inactive' })
      },
    })

  return (
    <div className="page-in">
      <PageHeader title={e.name} subtitle={`${e.code} · ${e.designation}`} crumbs={[{ label: 'Employees', to: '/engineer/employees' }, { label: e.name }]}
        actions={<>
          <Button onClick={edit}><Pencil size={16} />{t('Edit')}</Button>
          {e.archived
            ? <Button onClick={() => update('employees', e.id, { archived: false, status: 'Active' })}><RotateCcw size={16} />{t('Restore')}</Button>
            : <Button variant="ghost" onClick={archive}><Archive size={16} />{t('Archive')}</Button>}
        </>} />
      <Card className="mb-3">
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name={e.name} src={e.photo} size={56} />
          <div className="min-w-0 flex-1">
            <p className="num font-semibold">{e.phone}</p>
            <p className="text-sm text-muted">{t(e.category)}</p>
          </div>
          <StatusBadge status={e.status} />
          <ContactButtons phone={e.phone} name={e.name} />
          <Button onClick={() => navigate(`/engineer/messages?c=${openDirectChat('user-eng', e.id, e.name)}`)}><MessageSquare size={16} />{t('Message')}</Button>
        </div>
      </Card>
      <Tabs className="mb-3" value={tab} onChange={setTab} tabs={TABS.map((x) => ({ id: x, label: x }))} />

      {tab === 'Overview' && (
        <Card>
          <KeyValues cols={3} items={[['Mobile number', e.phone], ['Email', e.email], ['Address', e.address], ['Emergency contact', e.emergencyContact], ['Designation', e.designation], ['Category', t(e.category)], ['Skills', e.skills], ['Experience (years)', e.experience], ['Joining date', fmtDate(e.joiningDate)], ['Reporting supervisor', db.employees.find((x) => x.id === e.supervisorId)?.name], ['Salary type', t(e.salaryType)], ['Salary', inr(e.salaryAmount)], ['Overtime rate', inr(e.overtimeRate)], ['Payment details', e.paymentDetails], ['Leave balance', e.leaveBalance], ['App login', e.loginAccess ? t('Enabled (demo)') : t('Not enabled')]]} />
          <div className="mt-4">
            <p className="mb-1 text-sm font-bold">{t('Permissions')}: {e.permissionPreset}</p>
            <ul className="flex flex-wrap gap-1.5">{(db.settings.presets[e.permissionPreset] ?? []).map((p) => <li key={p} className="rounded-lg bg-surface2 px-2.5 py-1 text-xs">{t(PERMISSION_LABELS[p as Permission] ?? p)}</li>)}</ul>
          </div>
        </Card>
      )}
      {tab === 'Sites' && (
        <div className="space-y-2">
          <Button variant="primary" onClick={() => assign()}><MapPin size={16} />{t('Assign to site')}</Button>
          {sites.length === 0 ? <Card><EmptyState title="Not assigned to any site" /></Card> : sites.map((p) => (
            <Card key={p.id} className="flex flex-wrap items-center gap-2 !p-3">
              <button type="button" className="min-w-40 flex-1 text-left" onClick={() => navigate(`/engineer/buildings/${p.id}`)}>
                <span className="block text-sm font-semibold">{p.name}</span><span className="text-xs text-muted">{p.city} · {t(p.status)}</span>
              </button>
              <Button size="sm" onClick={() => assign(p.id)}><ArrowRightLeft size={14} />{t('Transfer')}</Button>
              <Button size="sm" variant="ghost" onClick={() => askConfirm({ title: 'Remove from this site?', body: p.name, danger: true, onConfirm: () => update('projects', p.id, { employeeIds: p.employeeIds.filter((x) => x !== e.id) }) })}>{t('Remove')}</Button>
            </Card>
          ))}
        </div>
      )}
      {tab === 'Salary' && (
        <div className="grid gap-3 lg:grid-cols-2">
          <Section title="Salary history" action={<Button size="sm" variant="primary" onClick={increment}><TrendingUp size={14} />{t('Increment')}</Button>}>
            <Timeline items={[...e.salaryHistory].reverse().map((h) => ({ title: `${inr(h.amount)} / ${t(e.salaryType)}`, detail: `${fmtDate(h.date)} · ${h.note}` }))} />
          </Section>
          <Section title="Payslips">
            {payrolls.length === 0 ? <EmptyState title="Nothing here yet" /> : (
              <ul className="divide-y divide-line">{payrolls.map((p) => <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm"><span>{fmtMonth(p.month)}</span><span className="flex items-center gap-2"><span className="num font-semibold">{inr(payrollNet(p))}</span><StatusBadge status={payrollOutstanding(db, p) > 0 ? (p.status === 'Draft' ? 'Draft' : 'Pending') : 'Paid'} /></span></li>)}</ul>
            )}
          </Section>
        </div>
      )}
      {tab === 'Attendance' && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2"><StatCard label="Payable days" value={payableDays(thisMonth)} /><StatCard label="Overtime h" value={approvedOvertime(thisMonth)} /><StatCard label="Absent" tone="red" value={thisMonth.filter((a) => a.status === 'Absent').length} /></div>
          <Card>
            <ul className="divide-y divide-line">{attendance.slice(0, 31).map((a) => <li key={a.id} className="flex flex-wrap items-center gap-2 py-2 text-sm"><span className="num w-28">{fmtDate(a.date)}</span><StatusBadge status={a.status} /><span className="num">{a.checkIn ?? '—'} → {a.checkOut ?? '—'}</span><span className="min-w-0 flex-1 truncate text-muted">{projectName(a.projectId)}</span></li>)}</ul>
            {attendance.length === 0 && <EmptyState title="Nothing here yet" />}
          </Card>
        </div>
      )}
      {tab === 'Tasks' && (
        <div className="space-y-2">
          <Button variant="primary" onClick={() => addTask(undefined, { assigneeId: e.id })}>{t('Assign Task')}</Button>
          {tasks.length === 0 ? <Card><EmptyState title="Nothing here yet" /></Card> : tasks.map((x) => (
            <button key={x.id} type="button" onClick={() => navigate(`/engineer/tasks?id=${x.id}`)} className="card flex w-full items-center gap-2 p-3 text-left">
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold break-words">{x.title}</span><span className="text-xs text-muted">{projectName(x.projectId)} · {fmtDate(x.dueDate)}</span></span>
              <StatusBadge status={isOverdue(x) ? 'Overdue' : x.status} />
            </button>
          ))}
        </div>
      )}
      {tab === 'Leave and Advances' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2"><StatCard label="Leave balance" value={e.leaveBalance} /><StatCard label="Advance to recover" tone="amber" value={inr(advanceBalance(db, e.id))} /></div>
          <Section title="Leave requests">
            <Timeline items={db.leaves.filter((l) => l.employeeId === e.id).map((l) => ({ title: `${t(l.type)} · ${l.days} ${t('days')}`, detail: `${fmtDate(l.from)} - ${fmtDate(l.to)} · ${t(l.status)} · ${l.reason}`, to: '/engineer/leaves' }))} />
          </Section>
          <AdvanceList employeeId={e.id} />
        </div>
      )}
      {tab === 'Expenses' && (
        <Card>
          <p className="mb-2 text-sm text-muted">{t('Submitted expenses')}: <b className="num">{inr(sumBy(db.expenses.filter((x) => x.submittedBy === e.id), (x) => x.amount))}</b></p>
          <Timeline items={db.expenses.filter((x) => x.submittedBy === e.id).map((x) => ({ title: `${x.title} · ${inr(x.amount)}`, detail: `${fmtDate(x.date)} · ${t(x.status)}`, to: `/engineer/expenses?id=${x.id}` }))} />
        </Card>
      )}
      {tab === 'Documents' && <DocumentsPage employeeId={e.id} />}
      {tab === 'Performance' && (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <StatCard label="Task completion" value={pct(decided ? (done / decided) * 100 : 0)} hint={`${done}/${decided}`} />
          <StatCard label="Overdue tasks" tone="red" value={tasks.filter(isOverdue).length} />
          <StatCard label="Returned for correction" tone="amber" value={tasks.filter((x) => x.history.some((h) => h.text.startsWith('Returned'))).length} />
          <StatCard label="Attendance this month" tone="green" value={pct(marked.length ? (payableDays(marked) / marked.length) * 100 : 0)} />
        </div>
      )}
    </div>
  )
}

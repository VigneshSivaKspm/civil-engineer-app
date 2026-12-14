import { Link } from 'react-router-dom'
import { CalendarOff, HandCoins, Inbox, ListChecks, Megaphone, MessageSquareWarning, Newspaper, PackagePlus, Receipt, ShieldPlus, Wallet } from 'lucide-react'
import { Avatar, Card, EmptyState, MoreLink, Section, StatCard, StatusBadge } from '@/components/ui'
import { useT } from '@/i18n'
import { hasPermission } from '@/services/permissions'
import { payrollOutstanding, sumBy } from '@/services/finance'
import { advanceBalance } from '@/services/payroll'
import { fmtDate, inr } from '@/utils/format'
import { useScope } from '@/features/scope'
import { addExpense, materialRequestForm, reportForm } from '@/features/forms'
import { greeting } from '@/features/dashboard/DashboardPage'
import { CheckInCard } from '@/features/work/CheckInCard'
import { isOpenTask, isOverdue } from '@/features/work/TasksPage'
import { leaveForm } from '@/features/people/LeavesPage'
import { reportSafety } from '@/features/records/SafetyPage'
import { advanceForm } from '@/features/work/PayrollPage'

export default function EmployeeHome() {
  const t = useT()
  const { db, user, projects, projectName } = useScope()
  const me = db.employees.find((e) => e.id === user.employeeId)!
  const tasks = db.tasks.filter((x) => x.assigneeId === me.id && isOpenTask(x)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const requests = db.materialRequests.filter((r) => r.requestedBy === me.id && !['Closed', 'Rejected', 'Received', 'Issued'].includes(r.status))
  const due = sumBy(db.payrolls.filter((p) => p.employeeId === me.id && p.status === 'Approved'), (p) => payrollOutstanding(db, p))
  const advance = sumBy(db.advances.filter((a) => a.employeeId === me.id), (a) => advanceBalance(db, a.id))
  const announcements = db.messages
    .filter((m) => db.conversations.some((c) => c.id === m.conversationId && c.type === 'Announcement' && c.participantIds.includes(me.id)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 2)
  const site = projects.find((p) => p.status === 'Ongoing') ?? projects[0]
  const can = (p: Parameters<typeof hasPermission>[2]) => hasPermission(db, user, p)

  const quick = [
    ...(can('submit_daily_reports') ? [{ label: 'Daily Update', icon: Newspaper, go: () => reportForm() }] : []),
    ...(can('request_materials') ? [{ label: 'Request Materials', icon: PackagePlus, go: () => materialRequestForm() }] : []),
    ...(can('submit_expenses') ? [{ label: 'Submit Expense', icon: Receipt, go: () => addExpense() }] : []),
    { label: 'Leave Request', icon: CalendarOff, go: () => leaveForm(me.id) },
    { label: 'Advance Request', icon: HandCoins, go: () => advanceForm(me.id) },
    ...(can('report_safety') ? [{ label: 'Safety Report', icon: ShieldPlus, go: () => reportSafety(me.id, { projectId: site?.id }) }] : []),
    { label: 'Report Issue', icon: MessageSquareWarning, go: () => reportSafety(me.id, { kind: 'Site Issue', projectId: site?.id }, 'Report a site issue') },
  ]

  return (
    <div className="page-in space-y-3">
      <div className="flex items-center gap-3">
        <Avatar name={me.name} src={me.photo} size={52} />
        <div className="min-w-0">
          <h1 className="text-xl font-bold break-words">{t(greeting())}, {me.name.split(' ')[0]}</h1>
          <p className="text-sm text-muted">{me.designation}{site ? ` · ${site.name}` : ''}</p>
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <CheckInCard />
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <StatCard label="Open tasks" icon={<ListChecks size={16} />} value={tasks.length} hint={`${tasks.filter(isOverdue).length} ${t('overdue')}`} to="/employee/tasks" />
            <StatCard label="Active requests" tone="amber" icon={<Inbox size={16} />} value={requests.length} to="/employee/materials" />
            <StatCard label="Salary pending" tone="green" icon={<Wallet size={16} />} value={inr(due, true)} hint={advance ? `${t('Advance')} ${inr(advance)}` : undefined} to="/employee/salary" />
            <StatCard label="Leave balance" icon={<CalendarOff size={16} />} value={me.leaveBalance} hint={t('days')} to="/employee/leave" />
          </div>
          <Card className="!p-3">
            <h2 className="mb-2 text-sm font-bold">{t('Quick Actions')}</h2>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {quick.map((a) => (
                <li key={a.label}>
                  <button type="button" onClick={a.go} className="flex h-full min-h-20 w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-line p-1.5 text-center text-[12px] leading-tight font-semibold hover:border-accent">
                    <a.icon size={20} className="text-accent-dark dark:text-accent" />{t(a.label)}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Section title="My Tasks" action={<MoreLink to="/employee/tasks" />}>
          {tasks.length === 0 ? <EmptyState title="Nothing here yet" /> : (
            <ul className="divide-y divide-line">
              {tasks.slice(0, 5).map((x) => (
                <li key={x.id}>
                  <Link to={`/employee/tasks?id=${x.id}`} className="flex items-center gap-2 py-2.5">
                    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold break-words">{x.title}</span><span className="text-xs text-muted">{projectName(x.projectId)} · {fmtDate(x.dueDate)}</span></span>
                    <StatusBadge status={isOverdue(x) ? 'Overdue' : x.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Announcements" action={<MoreLink to="/employee/messages" />}>
          {announcements.length === 0 ? <EmptyState title="No announcements" icon={<Megaphone size={24} />} /> : (
            <ul className="space-y-2">{announcements.map((m) => <li key={m.id} className="rounded-xl bg-surface2 p-3 text-sm"><p className="break-words">{m.text}</p><p className="mt-1 text-xs text-muted">{fmtDate(m.createdAt.slice(0, 10))}</p></li>)}</ul>
          )}
        </Section>
      </div>
    </div>
  )
}

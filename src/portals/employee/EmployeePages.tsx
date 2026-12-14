import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarOff, HandCoins, LogOut, PackageCheck, Plus } from 'lucide-react'
import { Avatar, Button, Card, EmptyState, KeyValues, Media, PageHeader, ProgressBar, Section, StatCard, StatusBadge } from '@/components/ui'
import { openForm, run } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { receiveGoods } from '@/store/actions'
import { useSession } from '@/store/session'
import { hasPermission } from '@/services/permissions'
import { currentStage, weightedProgress } from '@/services/progress'
import { advanceBalance, computePayroll } from '@/services/payroll'
import { payrollNet, payrollOutstanding, payrollPaid, poReceivedQty, sumBy } from '@/services/finance'
import { payableDays } from '@/services/attendance'
import { downloadPdf } from '@/services/reports/export'
import { PERMISSION_LABELS, type Permission } from '@/data/constants'
import { fmtDate, fmtMonth, inr, pct, today } from '@/utils/format'
import { useScope } from '@/features/scope'
import { AdvanceList, advanceForm, Breakdown, payslipSpec } from '@/features/work/PayrollPage'
import { leaveForm } from '@/features/people/LeavesPage'
import LeavesPage from '@/features/people/LeavesPage'
import RequestsPage from '@/features/materials/RequestsPage'
import ComplaintsPage from '@/features/records/ComplaintsPage'
import SafetyPage, { reportSafety } from '@/features/records/SafetyPage'
import { StageList } from '@/features/projects/StageList'
import { AppearanceSettings } from '@/features/settings/SettingsPage'
import { SwitchAccount } from '@/app/SwitchAccount'
import { InstallButton } from '@/app/pwa'

export function MyBuildings() {
  const t = useT()
  const { db, projects, employeeName } = useScope()
  const [params] = useSearchParams()
  const [open, setOpen] = useState(params.get('id') ?? '')
  return (
    <div className="page-in">
      <PageHeader title="My Buildings" />
      {projects.length === 0 ? <Card><EmptyState title="No site assigned yet" /></Card> : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {projects.map((p) => {
            const stages = db.stages.filter((s) => s.projectId === p.id)
            const progress = weightedProgress(stages)
            const expanded = open === p.id
            return (
              <li key={p.id} className={expanded ? 'lg:col-span-2' : undefined}>
                <Card className="overflow-hidden !p-0">
                  <Media src={p.image} alt={p.name} className="h-36 w-full object-cover" />
                  <div className="p-3.5">
                    <div className="flex items-start justify-between gap-2"><h2 className="min-w-0 font-semibold break-words">{p.name}</h2><StatusBadge status={p.status} /></div>
                    <p className="text-sm text-muted">{p.address}, {p.city}</p>
                    <div className="mt-2 flex items-center gap-2"><ProgressBar value={progress} /><span className="num text-sm font-semibold">{pct(progress)}</span></div>
                    <div className="mt-2"><KeyValues items={[['Current stage', t(currentStage(stages)?.title ?? '—')], ['Expected completion', fmtDate(p.endDate)], ['Site supervisor', p.supervisorId ? employeeName(p.supervisorId) : '—'], ['Code', p.code]]} /></div>
                    <Button className="mt-3 w-full" aria-expanded={expanded} onClick={() => setOpen(expanded ? '' : p.id)}>{t(expanded ? 'Hide stages' : 'View stages')}</Button>
                    {expanded && <div className="mt-3"><StageList projectId={p.id} /></div>}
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

export function MyMaterials() {
  const t = useT()
  const { db, user, ids, projectName } = useScope()
  const receiver = hasPermission(db, user, 'receive_materials')
  const deliveries = receiver ? db.purchaseOrders.filter((p) => ids.has(p.projectId) && ['Ordered', 'Partially Received'].includes(p.status)) : []
  const receive = (poId: string) => {
    const po = db.purchaseOrders.find((p) => p.id === poId)!
    openForm({
      title: `Receive ${po.number}`,
      description: 'Enter only what actually arrived.',
      fields: [
        ...po.items.map((i) => ({ name: i.id, label: `${i.name} (${i.unit}) · pending ${i.qty - poReceivedQty(db, po.id, i.id)}`, type: 'number' as const, full: true })),
        { name: 'note', label: 'Delivery note', full: true },
      ],
      initial: Object.fromEntries(po.items.map((i) => [i.id, i.qty - poReceivedQty(db, po.id, i.id)])),
      submitLabel: 'Confirm receipt',
      success: 'Stock updated',
      onSubmit: ({ note, ...quantities }) => receiveGoods(po.id, quantities as Record<string, number>, String(note ?? '')),
    })
  }
  return (
    <div className="space-y-3">
      {deliveries.length > 0 && (
        <Section title="Deliveries to receive">
          <ul className="space-y-2">
            {deliveries.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-3">
                <span className="min-w-40 flex-1"><span className="block text-sm font-semibold">{p.number} · {p.items.map((i) => `${i.name} × ${i.qty}`).join(', ')}</span><span className="text-xs text-muted">{projectName(p.projectId)} · {t('Expected delivery')} {fmtDate(p.expectedDate)}</span></span>
                <Button variant="primary" onClick={() => receive(p.id)}><PackageCheck size={16} />{t('Receive')}</Button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <RequestsPage />
    </div>
  )
}

export function MySalary() {
  const t = useT()
  const { db, user } = useScope()
  const me = db.employees.find((e) => e.id === user.employeeId)!
  const month = today().slice(0, 7)
  const estimate = computePayroll(db, me, month)
  const slips = db.payrolls.filter((p) => p.employeeId === me.id).sort((a, b) => b.month.localeCompare(a.month))
  const records = db.attendance.filter((a) => a.employeeId === me.id && a.date.startsWith(month))
  const advance = sumBy(db.advances.filter((a) => a.employeeId === me.id), (a) => advanceBalance(db, a.id))
  return (
    <div className="page-in space-y-3">
      <PageHeader title="My Salary" actions={<Button variant="primary" onClick={() => advanceForm(me.id)}><HandCoins size={16} />{t('Advance Request')}</Button>} />
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="Salary rate" value={inr(me.salaryAmount)} hint={t(me.salaryType)} />
        <StatCard label="Payable days this month" value={payableDays(records)} />
        <StatCard label="Salary pending" tone="amber" value={inr(sumBy(slips.filter((p) => p.status === 'Approved'), (p) => payrollOutstanding(db, p)))} />
        <StatCard label="Advance to recover" value={inr(advance)} />
      </div>
      <Section title="This month so far (estimate)">
        <Breakdown p={estimate} />
        <p className="mt-2 text-xs text-muted">{t('Only approved attendance is counted. The final payslip is prepared by the engineer.')}</p>
      </Section>
      <Section title="Payslips">
        {slips.filter((p) => p.status === 'Approved').length === 0 ? <EmptyState title="No payslips yet" /> : (
          <ul className="divide-y divide-line">
            {slips.filter((p) => p.status === 'Approved').map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="min-w-32 flex-1"><span className="block text-sm font-semibold">{fmtMonth(p.month)}</span><span className="num text-xs text-muted">{t('Net payable')} {inr(payrollNet(p))} · {t('Paid')} {inr(payrollPaid(db, p.id))}</span></span>
                <StatusBadge status={payrollOutstanding(db, p) > 0 ? (payrollPaid(db, p.id) > 0 ? 'Partially Paid' : 'Pending') : 'Paid'} />
                <Button size="sm" onClick={() => void run(() => downloadPdf(payslipSpec(p)))}>{t('Payslip PDF')}</Button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <AdvanceList employeeId={me.id} />
    </div>
  )
}

export function MyLeave() {
  const t = useT()
  const { db, user } = useScope()
  const me = db.employees.find((e) => e.id === user.employeeId)!
  return (
    <div className="space-y-3">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-sm text-muted">{t('Leave balance')}</p><p className="num text-2xl font-bold">{me.leaveBalance} {t('days')}</p></div>
        <Button variant="primary" onClick={() => leaveForm(me.id)}><CalendarOff size={16} />{t('Apply leave')}</Button>
      </Card>
      <LeavesPage />
    </div>
  )
}

export function MyIssues() {
  const t = useT()
  const { user } = useScope()
  return (
    <div className="space-y-4">
      <ComplaintsPage />
      <div>
        <Button variant="primary" className="mb-2" onClick={() => reportSafety(user.employeeId!, { kind: 'Site Issue' }, 'Report a site issue')}><Plus size={16} />{t('Report a site issue')}</Button>
        <p className="text-sm text-muted">{t('Site issues you report go to the engineer and are listed under Safety.')}</p>
      </div>
    </div>
  )
}

export const MySafety = () => <SafetyPage />

export function MyProfile() {
  const t = useT()
  const { db, user, projects } = useScope()
  const logout = useSession((s) => s.logout)
  const me = db.employees.find((e) => e.id === user.employeeId)!
  return (
    <div className="page-in max-w-3xl space-y-3">
      <PageHeader title="Profile" />
      <Card>
        <div className="mb-4 flex items-center gap-3">
          <Avatar name={me.name} src={me.photo} size={60} />
          <div><p className="text-lg font-bold">{me.name}</p><p className="text-sm text-muted">{me.designation} · {me.code}</p></div>
        </div>
        <KeyValues items={[['Mobile number', me.phone], ['Email', user.email], ['Address', me.address], ['Emergency contact', me.emergencyContact], ['Joining date', fmtDate(me.joiningDate)], ['Experience (years)', me.experience], ['Sites', projects.map((p) => p.name).join(', ')], ['Permissions', (db.settings.presets[me.permissionPreset] ?? []).map((p) => t(PERMISSION_LABELS[p as Permission] ?? p)).join(', ')]]} />
      </Card>
      <Card><AppearanceSettings /></Card>
      <Card><div className="flex flex-wrap gap-2"><InstallButton /><Button variant="danger" onClick={logout}><LogOut size={16} />{t('Logout')}</Button></div></Card>
      <Section title="Switch Demo Account"><SwitchAccount /></Section>
    </div>
  )
}

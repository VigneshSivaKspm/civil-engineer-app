import { useState } from 'react'
import { Banknote, Calculator, Check, FileDown, Plus } from 'lucide-react'
import { toast } from 'sonner'
import type { Employee, Payroll, SalaryAdvance } from '@/types'
import { Avatar, Button, Card, KeyValues, PageHeader, StatCard, StatusBadge, Tabs } from '@/components/ui'
import { ResourcePage } from '@/components/common/ResourcePage'
import { ExportMenu } from '@/components/common/ExportMenu'
import { openForm, run } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { getDb } from '@/store/db'
import { approvePayroll, decideAdvance, paySalary, requestAdvance, savePayroll } from '@/store/actions'
import { advanceBalance, computePayroll } from '@/services/payroll'
import { payrollGross, payrollNet, payrollOutstanding, payrollPaid, payrollRecovery, sumBy } from '@/services/finance'
import { downloadPdf, type DocumentSpec } from '@/services/reports/export'
import { fmtDate, fmtMonth, inr, today } from '@/utils/format'
import { useScope } from '../scope'
import { employeeOptions } from '../forms'
import { shiftMonth } from './TasksPage'

export function payslipSpec(p: Payroll): DocumentSpec {
  const db = getDb()
  const e = db.employees.find((x) => x.id === p.employeeId)!
  return {
    title: `Payslip - ${fmtMonth(p.month)}`,
    filename: `payslip-${e.name}-${p.month}`,
    demo: true,
    signature: true,
    meta: [['Employee', `${e.name} (${e.code})`], ['Designation', e.designation], ['Salary type', `${e.salaryType} · ${inr(e.salaryAmount)}`], ['Payable days', String(p.daysPayable)]],
    tables: [
      { heading: 'Earnings', columns: ['Component', 'Amount (₹)'], rows: [['Base earnings', p.baseEarnings], [`Approved overtime (${p.overtimeHours} h)`, p.overtimeAmount], ['Bonus', p.bonus], ['Incentive', p.incentive]], totals: ['Gross earnings', payrollGross(p)] },
      { heading: 'Deductions', columns: ['Component', 'Amount (₹)'], rows: [['Advance recovery', payrollRecovery(p)], [p.deductionNote || 'Approved deductions', p.deductions]], totals: ['Net payable', payrollNet(p)] },
      { heading: 'Payments', columns: ['Date', 'Mode', 'Amount (₹)'], rows: db.salaryPayments.filter((x) => x.payrollId === p.id).map((x) => [fmtDate(x.date), x.mode, x.amount]), totals: ['Outstanding', '', payrollOutstanding(db, p)] },
    ],
  }
}

const payrollForm = (employee: Employee, month: string, existing?: Payroll) =>
  openForm({
    title: `Payslip · ${employee.name} · ${fmtMonth(month)}`,
    fields: [
      ...(employee.salaryType === 'Contract' || employee.salaryType === 'Quantity' ? [{ name: 'contractAmount', label: 'Contract / quantity amount (₹)', type: 'money' as const, required: true }] : []),
      { name: 'bonus', label: 'Bonus (₹)', type: 'money' },
      { name: 'incentive', label: 'Incentive (₹)', type: 'money' },
      { name: 'deductions', label: 'Approved deductions (₹)', type: 'money' },
      { name: 'deductionNote', label: 'Deduction reason', full: true },
    ],
    initial: { bonus: existing?.bonus ?? 0, incentive: existing?.incentive ?? 0, deductions: existing?.deductions ?? 0, deductionNote: existing?.deductionNote, contractAmount: existing?.baseEarnings ?? employee.salaryAmount },
    submitLabel: 'Calculate and save',
    onSubmit: (v) => savePayroll(employee.id, month, v as never),
  })

const payForm = (p: Payroll) =>
  openForm({
    title: 'Record salary payment',
    fields: [{ name: 'amount', label: 'Amount (₹)', type: 'money', required: true, min: 1 }, { name: 'mode', label: 'Payment mode', type: 'select', options: ['Cash', 'UPI', 'Bank Transfer', 'Cheque'], required: true }],
    initial: { amount: payrollOutstanding(getDb(), p), mode: 'Bank Transfer' },
    success: 'Salary payment recorded',
    onSubmit: (v) => paySalary(p.id, Number(v.amount), String(v.mode)),
  })

export const advanceForm = (employeeId?: string) =>
  openForm({
    title: 'Advance Request',
    fields: [
      ...(employeeId ? [] : [{ name: 'employeeId', label: 'Employee', type: 'select' as const, options: employeeOptions, required: true, full: true }]),
      { name: 'amount', label: 'Amount (₹)', type: 'money', required: true, min: 100 },
      { name: 'reason', label: 'Reason', required: true, full: true },
    ],
    submitLabel: 'Submit',
    success: 'Advance request submitted',
    onSubmit: (v) => { requestAdvance(employeeId ?? String(v.employeeId), Number(v.amount), String(v.reason)) },
  })

export function Breakdown({ p }: { p: Omit<Payroll, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'companyId' | 'status' | 'month' | 'employeeId'> }) {
  const full = p as Payroll
  return (
    <KeyValues items={[['Payable days', p.daysPayable], ['Base earnings', inr(p.baseEarnings)], [`Overtime (${p.overtimeHours} h)`, inr(p.overtimeAmount)], ['Bonus + incentive', inr(p.bonus + p.incentive)], ['Gross earnings', inr(payrollGross(full))], ['Advance recovery', `− ${inr(payrollRecovery(full))}`], ['Deductions', `− ${inr(p.deductions)}`], ['Net payable', <b key="n">{inr(payrollNet(full))}</b>]]} />
  )
}

export function AdvanceList({ employeeId }: { employeeId?: string }) {
  const t = useT()
  const { db, eng, employeeName } = useScope()
  return (
    <ResourcePage<SalaryAdvance>
      embedded
      title="Salary advances"
      rows={db.advances.filter((a) => !employeeId || a.employeeId === employeeId)}
      name={(a) => (employeeId ? a.reason : employeeName(a.employeeId))}
      sub={(a) => fmtDate(a.date)}
      status={(a) => a.status}
      tabs={['Requested', 'Approved', 'Paid', 'Rejected']}
      columns={[
        { label: 'Amount', value: (a) => a.amount, kind: 'money' },
        { label: 'Yet to recover', value: (a) => advanceBalance(db, a.id), kind: 'money' },
        { label: 'Reason', value: (a) => a.reason },
        { label: 'Status', value: (a) => a.status, kind: 'status' },
      ]}
      add={{ label: 'Advance Request', onClick: () => advanceForm(employeeId) }}
      actions={eng ? [
        { label: 'Approve', variant: 'success', show: (a) => a.status === 'Requested', onClick: (a) => decideAdvance(a.id, 'Approved') },
        { label: 'Reject', show: (a) => a.status === 'Requested', onClick: (a) => decideAdvance(a.id, 'Rejected') },
        { label: 'Mark as paid', variant: 'primary', show: (a) => a.status === 'Approved', onClick: (a) => decideAdvance(a.id, 'Paid') },
      ] : undefined}
      emptyHint={t('Advances are recovered from later payslips, never twice.')}
    />
  )
}

export default function PayrollPage() {
  const t = useT()
  const { db } = useScope()
  const [tab, setTab] = useState<'payroll' | 'advances'>('payroll')
  const [month, setMonth] = useState(today().slice(0, 7))
  const people = db.employees.filter((e) => !e.archived && e.status !== 'Inactive')
  const slips = db.payrolls.filter((p) => p.month === month)
  const slipOf = (id: string) => slips.find((p) => p.employeeId === id)
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(today().slice(0, 7), -i))
  const generateAll = () => {
    const missing = people.filter((e) => !slipOf(e.id))
    if (!missing.length) return toast.info(t('Every employee already has a payslip for this month'))
    missing.forEach((e) => savePayroll(e.id, month, {}))
    toast.success(`${missing.length} ${t('payslips prepared as drafts')}`)
  }

  return (
    <div className="page-in">
      <PageHeader title="Payroll" actions={
        <ExportMenu build={() => ({
          title: `Payroll report - ${fmtMonth(month)}`, filename: `payroll-${month}`,
          tables: [{ columns: ['Employee', 'Days', 'Gross', 'Recovery', 'Deductions', 'Net', 'Paid', 'Outstanding'], rows: slips.map((p) => [db.employees.find((e) => e.id === p.employeeId)?.name ?? '', p.daysPayable, payrollGross(p), payrollRecovery(p), p.deductions, payrollNet(p), payrollPaid(db, p.id), payrollOutstanding(db, p)]), totals: ['Total', '', sumBy(slips, payrollGross), sumBy(slips, payrollRecovery), sumBy(slips, (p) => p.deductions), sumBy(slips, payrollNet), sumBy(slips, (p) => payrollPaid(db, p.id)), sumBy(slips, (p) => payrollOutstanding(db, p))] }],
        })} />
      } />
      <Tabs className="mb-3 max-w-xs" value={tab} onChange={setTab} tabs={[{ id: 'payroll', label: 'Payroll' }, { id: 'advances', label: 'Advances', count: db.advances.filter((a) => a.status === 'Requested').length }]} />
      {tab === 'advances' ? <AdvanceList /> : (
        <ResourcePage<Employee>
          embedded
          title="Payroll"
          rows={people}
          pageSize={15}
          name={(e) => e.name}
          sub={(e) => `${e.designation} · ${e.salaryType}`}
          lead={(e) => <Avatar name={e.name} src={e.photo} />}
          status={(e) => { const p = slipOf(e.id); return !p ? 'Not prepared' : p.status === 'Draft' ? 'Draft' : payrollOutstanding(db, p) === 0 ? 'Paid' : payrollPaid(db, p.id) > 0 ? 'Partially Paid' : 'Approved' }}
          tabs={['Not prepared', 'Draft', 'Approved', 'Partially Paid', 'Paid']}
          header={
            <div className="mb-3 space-y-3">
              <div className="flex flex-wrap gap-2">
                <select className="field !w-auto" aria-label={t('Month')} value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}</select>
                <Button variant="primary" onClick={generateAll}><Calculator size={17} />{t('Prepare all payslips')}</Button>
              </div>
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                <StatCard label="Payslips" value={`${slips.length} / ${people.length}`} />
                <StatCard label="Net payable" value={inr(sumBy(slips, payrollNet), true)} />
                <StatCard label="Paid" tone="green" value={inr(sumBy(slips, (p) => payrollPaid(db, p.id)), true)} />
                <StatCard label="Outstanding salary" tone="amber" value={inr(sumBy(slips, (p) => payrollOutstanding(db, p)), true)} />
              </div>
            </div>
          }
          columns={[
            { label: 'Days', value: (e) => slipOf(e.id)?.daysPayable ?? computePayroll(db, e, month).daysPayable, kind: 'number' },
            { label: 'Net payable', value: (e) => { const p = slipOf(e.id); return p ? payrollNet(p) : 0 }, kind: 'money' },
            { label: 'Paid', value: (e) => { const p = slipOf(e.id); return p ? payrollPaid(db, p.id) : 0 }, kind: 'money' },
            { label: 'Outstanding', value: (e) => { const p = slipOf(e.id); return p ? payrollOutstanding(db, p) : 0 }, kind: 'money' },
          ]}
          actions={[
            { label: 'Calculate', icon: <Plus size={15} />, show: (e) => slipOf(e.id)?.status !== 'Approved', onClick: (e) => payrollForm(e, month, slipOf(e.id)) },
            { label: 'Approve', icon: <Check size={15} />, variant: 'success', show: (e) => slipOf(e.id)?.status === 'Draft', onClick: (e) => void run(() => approvePayroll(slipOf(e.id)!.id), 'Payslip approved') },
            { label: 'Pay salary', icon: <Banknote size={15} />, variant: 'primary', show: (e) => { const p = slipOf(e.id); return p?.status === 'Approved' && payrollOutstanding(db, p) > 0 }, onClick: (e) => payForm(slipOf(e.id)!) },
            { label: 'Payslip PDF', icon: <FileDown size={15} />, show: (e) => !!slipOf(e.id), onClick: (e) => void run(() => downloadPdf(payslipSpec(slipOf(e.id)!))) },
          ]}
          detail={(e) => {
            const p = slipOf(e.id)
            return (
              <Card className="space-y-2">
                <h3 className="text-sm font-bold">{p ? t('Calculation') : t('Preview from approved attendance')}</h3>
                <Breakdown p={p ?? computePayroll(db, e, month)} />
                {p && <p className="text-sm"><StatusBadge status={p.status} /> · {t('Outstanding')}: <b className="num">{inr(payrollOutstanding(db, p))}</b></p>}
                <p className="text-xs text-muted">Monthly salaries are prorated over {db.settings.work.prorationDays} payable days (change in Settings).</p>
              </Card>
            )
          }}
        />
      )}
    </div>
  )
}

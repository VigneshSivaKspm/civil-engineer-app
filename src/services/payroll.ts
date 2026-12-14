import type { DB, Employee, Payroll } from '@/types'
import { approvedOvertime, payableDays } from './attendance'
import { payrollRecovery, sum, sumBy } from './finance'

export const advanceBalance = (db: DB, advanceId: string, ignorePayrollId?: string) => {
  const a = db.advances.find((x) => x.id === advanceId)
  if (!a || a.status !== 'Paid') return 0
  const recovered = sumBy(db.payrolls.filter((p) => p.id !== ignorePayrollId), (p) => sumBy(p.advanceRecoveries.filter((r) => r.advanceId === advanceId), (r) => r.amount))
  return Math.max(0, sum([a.amount, -recovered]))
}

/** Allocates open advances to a payslip, never more than is still owed and never more than the earnings. */
export function planRecoveries(db: DB, employeeId: string, limit: number, ignorePayrollId?: string) {
  let left = Math.max(0, limit)
  const out: Payroll['advanceRecoveries'] = []
  for (const a of db.advances.filter((x) => x.employeeId === employeeId && x.status === 'Paid').sort((x, y) => x.date.localeCompare(y.date))) {
    const take = Math.min(left, advanceBalance(db, a.id, ignorePayrollId))
    if (take > 0) {
      out.push({ advanceId: a.id, amount: take })
      left = sum([left, -take])
    }
  }
  return out
}

export function computePayroll(db: DB, e: Employee, month: string, extra: { bonus?: number; incentive?: number; deductions?: number; contractAmount?: number } = {}) {
  const records = db.attendance.filter((a) => a.employeeId === e.id && a.date.startsWith(month))
  const days = payableDays(records)
  const overtimeHours = approvedOvertime(records)
  const { prorationDays, hoursPerDay } = db.settings.work
  let base: number
  if (e.salaryType === 'Daily') base = e.salaryAmount * days
  else if (e.salaryType === 'Weekly') base = (e.salaryAmount / 6) * days
  else if (e.salaryType === 'Monthly') base = prorationDays ? e.salaryAmount * Math.min(1, days / prorationDays) : 0
  else if (e.salaryType === 'Hourly') base = e.salaryAmount * sumBy(records.filter((r) => r.approval === 'Approved'), (r) => r.hours || (r.status === 'Half Day' ? hoursPerDay / 2 : 0))
  else base = extra.contractAmount ?? e.salaryAmount
  base = Math.round(base)
  const overtimeAmount = Math.round(overtimeHours * e.overtimeRate)
  const bonus = extra.bonus ?? 0
  const incentive = extra.incentive ?? 0
  const deductions = extra.deductions ?? 0
  const existing = db.payrolls.find((p) => p.employeeId === e.id && p.month === month)
  const advanceRecoveries = planRecoveries(db, e.id, sum([base, overtimeAmount, bonus, incentive, -deductions]), existing?.id)
  return { daysPayable: days, baseEarnings: base, overtimeHours, overtimeAmount, bonus, incentive, deductions, advanceRecoveries }
}
export { payrollRecovery }

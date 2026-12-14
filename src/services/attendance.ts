import type { Attendance, DB } from '@/types'

export const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
export const hoursBetween = (a?: string, b?: string) => (a && b ? Math.max(0, Math.round(((toMinutes(b) - toMinutes(a)) / 60) * 100) / 100) : 0)

const worked = (s: string) => s === 'Present' || s === 'Half Day' || s === 'Overtime'

/** Rejects duplicate open check-ins and overlapping time at two sites on the same day. */
export function validateAttendance(db: DB, a: Pick<Attendance, 'employeeId' | 'projectId' | 'date' | 'status' | 'checkIn' | 'checkOut'>, ignoreId?: string): string | null {
  const same = db.attendance.filter((x) => x.id !== ignoreId && x.employeeId === a.employeeId && x.date === a.date && x.approval !== 'Rejected')
  if (a.checkIn && a.checkOut && toMinutes(a.checkOut) <= toMinutes(a.checkIn)) return 'Check-out must be after check-in'
  if (!a.checkOut && a.checkIn && same.some((x) => x.checkIn && !x.checkOut)) return 'This employee already has an open check-in'
  if (same.some((x) => x.projectId === a.projectId)) return 'Attendance is already recorded for this site and date'
  if (same.some((x) => !worked(x.status)) || (same.length > 0 && !worked(a.status))) return 'Another attendance status is already recorded for this date'
  for (const x of same) {
    if (!a.checkIn || !x.checkIn) return 'Enter check-in times to split a day between two sites'
    const end = (v?: string) => (v ? toMinutes(v) : 24 * 60)
    if (toMinutes(a.checkIn) < end(x.checkOut) && toMinutes(x.checkIn) < end(a.checkOut)) return 'Time overlaps attendance at another site'
  }
  return null
}

/** Days that earn pay in a month (approved records only; max one day per date). */
export function payableDays(records: Attendance[]) {
  const byDate = new Map<string, number>()
  for (const r of records) {
    if (r.approval !== 'Approved') continue
    const v = r.status === 'Half Day' ? 0.5 : ['Present', 'Overtime', 'Paid Leave', 'Weekly Holiday'].includes(r.status) ? 1 : 0
    byDate.set(r.date, Math.min(1, Math.max(v, byDate.get(r.date) ?? 0)))
  }
  return [...byDate.values()].reduce((a, v) => a + v, 0)
}
export const approvedOvertime = (records: Attendance[]) => records.filter((r) => r.approval === 'Approved').reduce((a, r) => a + r.overtimeHours, 0)

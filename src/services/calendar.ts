import type { DB } from '@/types'
import { isActiveRequest, requestBalance } from './finance'

export interface CalendarItem {
  id: string
  date: string
  time?: string
  title: string
  type: string
  projectId?: string
  link: string
  custom?: boolean
}

/** One list built from every dated record, plus the events added by hand. */
export function calendarEvents(db: DB): CalendarItem[] {
  const out: CalendarItem[] = db.events.map((e) => ({ id: e.id, date: e.date, time: e.time, title: e.title, type: e.type, projectId: e.projectId, link: '/engineer/calendar', custom: true }))
  for (const t of db.tasks) if (!['Completed', 'Cancelled'].includes(t.status)) out.push({ id: t.id, date: t.dueDate, title: t.title, type: 'Task', projectId: t.projectId, link: `/engineer/tasks?id=${t.id}` })
  for (const v of db.siteVisits) if (v.status !== 'Cancelled') out.push({ id: v.id, date: v.date, time: v.time, title: v.purpose, type: 'Site Visit', projectId: v.projectId, link: '/engineer/site-visits' })
  for (const po of db.purchaseOrders) if (['Ordered', 'Partially Received'].includes(po.status)) out.push({ id: po.id, date: po.expectedDate, title: `${po.number} delivery`, type: 'Delivery', projectId: po.projectId, link: `/engineer/purchase-orders?id=${po.id}` })
  for (const r of db.paymentRequests) if (isActiveRequest(r) && requestBalance(db, r) > 0) out.push({ id: r.id, date: r.dueDate, title: `${r.number} · ${r.purpose}`, type: 'Payment Due', projectId: r.projectId, link: `/engineer/payments?id=${r.id}` })
  for (const i of db.inspections) if (i.status === 'Scheduled') out.push({ id: i.id, date: i.date, title: i.title, type: 'Inspection', projectId: i.projectId, link: `/engineer/inspections?id=${i.id}` })
  for (const p of db.projects) if (!p.archived && p.status !== 'Completed') out.push({ id: `${p.id}-end`, date: p.endDate, title: `${p.name} completion`, type: 'Deadline', projectId: p.id, link: `/engineer/buildings/${p.id}` })
  for (const m of db.maintenance) if (m.appointmentDate && m.status === 'Scheduled') out.push({ id: m.id, date: m.appointmentDate, title: m.title, type: 'Maintenance', projectId: m.projectId, link: '/engineer/maintenance' })
  // Salary day: the 5th of the next month for every payroll that still has money to pay.
  for (const month of new Set(db.payrolls.map((p) => p.month))) {
    const [y, m] = month.split('-').map(Number)
    const next = new Date(y, m, 5)
    out.push({ id: `salary-${month}`, date: `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-05`, title: `Salary date for ${month}`, type: 'Salary', link: '/engineer/payroll' })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''))
}

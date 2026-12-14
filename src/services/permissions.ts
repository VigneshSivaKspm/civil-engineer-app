import type { DB, Project, User } from '@/types'
import type { Permission } from '@/data/constants'

/** Projects a signed-in user is allowed to see. Every portal reads through this. */
export function visibleProjects(db: DB, user: User): Project[] {
  const all = db.projects.filter((p) => !p.archived)
  if (user.role === 'engineer') return all
  if (user.role === 'employee') {
    return all.filter((p) => p.supervisorId === user.employeeId || p.employeeIds.includes(user.employeeId ?? '') || db.tasks.some((t) => t.projectId === p.id && t.assigneeId === user.employeeId))
  }
  return all.filter((p) => p.customerId === user.customerId)
}
export const canAccessProject = (db: DB, user: User, projectId: string) => visibleProjects(db, user).some((p) => p.id === projectId)

export function hasPermission(db: DB, user: User, permission: Permission): boolean {
  if (user.role === 'engineer') return true
  if (user.role !== 'employee') return false
  const e = db.employees.find((x) => x.id === user.employeeId)
  return !!e && (db.settings.presets[e.permissionPreset] ?? []).includes(permission)
}

/** Customer-safe view of records: published / shared items only, own projects only. */
export function customerView(db: DB, customerId: string) {
  const projects = db.projects.filter((p) => p.customerId === customerId && !p.archived)
  const ids = new Set(projects.map((p) => p.id))
  const mine = <T extends { projectId?: string; archived?: boolean }>(a: T[]) => a.filter((x) => !!x.projectId && ids.has(x.projectId) && !x.archived)
  return {
    projects,
    reports: mine(db.dailyReports).filter((r) => r.status === 'Published'),
    gallery: mine(db.gallery).filter((g) => g.customerVisible),
    documents: db.documents.filter((d) => !d.archived && d.customerVisible && ((d.projectId && ids.has(d.projectId)) || d.customerId === customerId)),
    requests: db.paymentRequests.filter((r) => r.customerId === customerId && r.state !== 'Draft' && !r.archived),
    payments: db.payments.filter((r) => r.customerId === customerId),
    tasks: mine(db.tasks).filter((t) => t.customerVisible),
    changeOrders: mine(db.changeOrders),
    approvals: mine(db.approvals),
    complaints: mine(db.complaints),
    visits: mine(db.siteVisits),
    maintenance: mine(db.maintenance),
  }
}

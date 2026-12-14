import { useData } from '@/store/db'
import { useSession, useUser } from '@/store/session'
import { visibleProjects } from '@/services/permissions'

/** Data limited to what the signed-in user may see, optionally narrowed to one building. */
export function useScope(projectId?: string) {
  const db = useData()
  const user = useUser()!
  const projects = visibleProjects(db, user)
  const ids = new Set(projectId ? [projectId] : projects.map((p) => p.id))
  return {
    db,
    user,
    projects,
    ids,
    eng: user.role === 'engineer',
    inScope: (r: { projectId?: string }) => (projectId ? r.projectId === projectId : user.role === 'engineer' || (!!r.projectId && ids.has(r.projectId))),
    projectName: (id?: string) => db.projects.find((p) => p.id === id)?.name ?? 'Office / General',
    customerName: (id?: string) => db.customers.find((c) => c.id === id)?.name ?? '—',
    employeeName: (id?: string) => db.employees.find((e) => e.id === id)?.name ?? '—',
    materialName: (id?: string) => db.materials.find((m) => m.id === id)?.name ?? '—',
  }
}
export interface PageProps {
  /** When set, the screen is embedded inside one building. */
  projectId?: string
}

/** True while previewing as a family member who is not allowed to see payment information. */
export function usePaymentsHidden() {
  const id = useSession((s) => s.previewFamilyId)
  return useData().family.some((f) => f.id === id && !f.canSeePayments)
}

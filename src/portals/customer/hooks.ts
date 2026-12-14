import { create } from 'zustand'
import { customerView } from '@/services/permissions'
import { useSession } from '@/store/session'
import { useScope } from '@/features/scope'

const useSelected = create<{ id: string; setId: (id: string) => void }>()((set) => ({ id: '', setId: (id) => set({ id }) }))

/** Everything a building owner (or an invited family member) is allowed to see. */
export function useCustomer() {
  const { db, user, projectName } = useScope()
  const view = customerView(db, user.customerId ?? '')
  const { id, setId } = useSelected()
  const project = view.projects.find((p) => p.id === id) ?? view.projects.find((p) => p.status === 'Ongoing') ?? view.projects[0]
  const previewId = useSession((s) => s.previewFamilyId)
  const member = db.family.find((f) => f.id === previewId && f.customerId === user.customerId)
  return { db, user, view, project, setId, projectName, member, canSeePayments: member ? member.canSeePayments : true }
}

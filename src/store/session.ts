import { create } from 'zustand'
import type { User } from '@/types'
import { useDb } from './db'

const KEY = 'buildone.session'
const read = (): { userId: string | null; previewFamilyId: string | null } => {
  for (const store of [sessionStorage, localStorage]) {
    const v = store.getItem(KEY)
    if (v) return { userId: v, previewFamilyId: null }
  }
  return { userId: null, previewFamilyId: null }
}

interface SessionState {
  userId: string | null
  previewFamilyId: string | null
  login: (email: string, password: string, remember: boolean) => User | null
  loginAs: (userId: string, remember?: boolean) => void
  logout: () => void
  setPreview: (id: string | null) => void
}

/**
 * Demo-only sign in. Credentials live in local data and guard nothing but this browser's screens.
 * The session is kept per tab so two tabs can show two different demo roles.
 */
export const useSession = create<SessionState>()((set, get) => ({
  ...read(),
  login: (email, password, remember) => {
    const id = email.trim().toLowerCase()
    const user = useDb.getState().db.users.find((u) => (u.email.toLowerCase() === id || u.phone === id) && u.password === password)
    if (user) get().loginAs(user.id, remember)
    return user ?? null
  },
  loginAs: (userId, remember = true) => {
    sessionStorage.setItem(KEY, userId)
    if (remember) localStorage.setItem(KEY, userId)
    else localStorage.removeItem(KEY)
    set({ userId, previewFamilyId: null })
  },
  logout: () => {
    sessionStorage.removeItem(KEY)
    localStorage.removeItem(KEY)
    set({ userId: null, previewFamilyId: null })
  },
  setPreview: (previewFamilyId) => set({ previewFamilyId }),
}))

export const useUser = (): User | null => {
  const id = useSession((s) => s.userId)
  return useDb((s) => s.db.users.find((u) => u.id === id) ?? null)
}
export const currentUser = () => useDb.getState().db.users.find((u) => u.id === useSession.getState().userId) ?? null
/** Identifier used for messages and notifications. */
export const partyOf = (u: User) => u.employeeId ?? u.customerId ?? u.id
export const homeFor = (u: User) => (u.role === 'engineer' ? '/engineer' : u.role === 'employee' ? '/employee' : '/customer')

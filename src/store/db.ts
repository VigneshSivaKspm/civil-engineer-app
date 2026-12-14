import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import type { Base, CollectionName, Collections, DB, Settings } from '@/types'
import { COMPANY_ID, createSeed, defaultSettings } from '@/data/seed'
import { nowISO, uid } from '@/utils/format'
import { useUI } from './ui'

export const DB_KEY = 'buildone.db'
export const DB_VERSION = 1

export type NewRecord<K extends CollectionName> = Omit<Collections[K], keyof Base> & Partial<Base>

export const isValidDB = (db: unknown): db is DB => {
  if (!db || typeof db !== 'object') return false
  const d = db as Record<string, unknown>
  return Array.isArray(d.users) && Array.isArray(d.projects) && Array.isArray(d.customers) && typeof d.settings === 'object'
}

/** localStorage wrapper that reports quota / corruption problems instead of crashing. */
const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      const raw = localStorage.getItem(name)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      if (!isValidDB(parsed?.state?.db)) throw new Error('Stored data has an unexpected shape')
      return raw
    } catch (error) {
      console.warn('BuildOne: stored data could not be read; loading demo data.', error)
      try {
        const bad = localStorage.getItem(name)
        if (bad) localStorage.setItem(`${name}.corrupt`, bad)
      } catch (backupError) {
        console.warn('BuildOne: could not keep a copy of the unreadable data.', backupError)
      }
      queueMicrotask(() => useUI.getState().setStorageError('Saved data could not be read. Demo data was loaded and a copy of the old data was kept.'))
      return null
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value)
    } catch (error) {
      console.error('BuildOne: could not save data.', error)
      queueMicrotask(() => useUI.getState().setStorageError('Browser storage is full or blocked. Your latest change is not saved.'))
    }
  },
  removeItem: (name) => localStorage.removeItem(name),
}

interface DbState {
  db: DB
  add: <K extends CollectionName>(name: K, data: NewRecord<K>, by?: string) => Collections[K]
  addMany: <K extends CollectionName>(name: K, data: NewRecord<K>[], by?: string) => Collections[K][]
  update: <K extends CollectionName>(name: K, id: string, patch: Partial<Collections[K]>) => void
  remove: <K extends CollectionName>(name: K, id: string) => void
  setSettings: (patch: Partial<Settings>) => void
  replace: (db: DB) => void
  reset: () => void
}

/** Fills collections / settings missing from older saved data. */
function withDefaults(db: DB): DB {
  const empty = createEmptyCollections()
  const s = defaultSettings()
  return {
    ...empty,
    ...db,
    settings: {
      ...s, ...db.settings,
      company: { ...s.company, ...db.settings?.company }, app: { ...s.app, ...db.settings?.app }, work: { ...s.work, ...db.settings?.work },
    },
  }
}
const NAMES: CollectionName[] = ['users', 'customers', 'employees', 'projects', 'stages', 'milestones', 'tasks', 'attendance', 'leaves', 'advances', 'payrolls', 'salaryPayments', 'suppliers', 'materials', 'stockItems', 'stockTx', 'materialRequests', 'purchaseOrders', 'goodsReceipts', 'supplierPayments', 'supplierQuotes', 'equipment', 'subcontractors', 'expenses', 'payments', 'paymentRequests', 'quotations', 'boqs', 'changeOrders', 'approvals', 'dailyReports', 'gallery', 'documents', 'inspections', 'safety', 'leads', 'complaints', 'siteVisits', 'maintenance', 'handovers', 'family', 'conversations', 'messages', 'notifications', 'activity', 'events', 'calculations', 'cashEntries']
export const COLLECTION_NAMES = NAMES
const createEmptyCollections = () => Object.fromEntries(NAMES.map((n) => [n, []])) as unknown as DB

const stamp = <K extends CollectionName>(name: K, data: NewRecord<K>, by: string): Collections[K] => {
  const at = nowISO()
  return { id: uid(name.slice(0, 3)), companyId: COMPANY_ID, createdAt: at, updatedAt: at, createdBy: by, ...data } as unknown as Collections[K]
}

export const useDb = create<DbState>()(
  persist(
    (set) => ({
      db: createSeed(),
      add: (name, data, by = 'user-eng') => {
        const record = stamp(name, data, by)
        set((s) => ({ db: { ...s.db, [name]: [record, ...s.db[name]] } }))
        return record
      },
      addMany: (name, data, by = 'user-eng') => {
        const records = data.map((d) => stamp(name, d, by))
        set((s) => ({ db: { ...s.db, [name]: [...records, ...s.db[name]] } }))
        return records
      },
      update: (name, id, patch) =>
        set((s) => ({ db: { ...s.db, [name]: (s.db[name] as Base[]).map((r) => (r.id === id ? { ...r, ...patch, updatedAt: nowISO() } : r)) } })),
      remove: (name, id) => set((s) => ({ db: { ...s.db, [name]: (s.db[name] as Base[]).filter((r) => r.id !== id) } })),
      setSettings: (patch) => set((s) => ({ db: { ...s.db, settings: { ...s.db.settings, ...patch } } })),
      replace: (db) => set({ db: withDefaults(db) }),
      reset: () => set({ db: createSeed() }),
    }),
    {
      name: DB_KEY,
      version: DB_VERSION,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ db: s.db }),
      // Older versions keep their records; new fields are filled from defaults.
      migrate: (persisted) => persisted as { db: DB },
      merge: (persisted, current) => {
        const p = persisted as { db?: DB } | undefined
        return { ...current, db: p?.db ? withDefaults(p.db) : current.db }
      },
    },
  ),
)

export function initDb() {
  // Persist the seed on first run so it never regenerates.
  if (!localStorage.getItem(DB_KEY)) useDb.setState((s) => ({ db: s.db }))
  window.addEventListener('storage', (e) => {
    if (e.key === DB_KEY) void useDb.persist.rehydrate()
  })
}

export const getDb = () => useDb.getState().db
export const byId = <T extends { id: string }>(list: T[], id: string | undefined | null) => (id ? list.find((x) => x.id === id) : undefined)
export const useData = () => useDb((s) => s.db)

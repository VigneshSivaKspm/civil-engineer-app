import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Theme = 'light' | 'dark' | 'system'
export type Lang = 'en' | 'ta'

interface UIState {
  theme: Theme
  lang: Lang
  sidebarCollapsed: boolean
  hideMoney: boolean
  storageError: string | null
  setTheme: (t: Theme) => void
  setLang: (l: Lang) => void
  toggleSidebar: () => void
  toggleMoney: () => void
  setStorageError: (m: string | null) => void
}

export const useUI = create<UIState>()(
  persist(
    (set) => ({
      theme: 'light',
      lang: 'en',
      sidebarCollapsed: false,
      hideMoney: false,
      storageError: null,
      setTheme: (theme) => set({ theme }),
      setLang: (lang) => set({ lang }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      toggleMoney: () => set((s) => ({ hideMoney: !s.hideMoney })),
      setStorageError: (storageError) => set({ storageError }),
    }),
    { name: 'buildone.ui', partialize: (s) => ({ theme: s.theme, lang: s.lang, sidebarCollapsed: s.sidebarCollapsed, hideMoney: s.hideMoney }) },
  ),
)

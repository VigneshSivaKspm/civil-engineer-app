import { useEffect } from 'react'
import { RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import { DialogHost } from '@/components/ui/dialogs'
import { useDb } from '@/store/db'
import { useUI } from '@/store/ui'
import { setFormatPrefs } from '@/utils/format'
import { router } from './router'
import { UpdatePrompt } from './pwa'

/** Applies theme and language to the document element. */
function usePreferences() {
  const theme = useUI((s) => s.theme)
  const lang = useUI((s) => s.lang)
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b1824' : '#102A43')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => { document.documentElement.lang = lang }, [lang])
}

export function App() {
  usePreferences()
  const { grouping, dateFormat } = useDb((s) => s.db.settings.app)
  const lang = useUI((s) => s.lang)
  // Formatting preferences are module state, so set them before children render.
  setFormatPrefs(grouping, dateFormat)
  return (
    <>
      {/* Remounting on a format change makes every visible amount and date update at once. */}
      <RouterProvider key={`${grouping}-${dateFormat}`} router={router} />
      <DialogHost />
      <Toaster position="top-center" richColors closeButton theme="system" toastOptions={{ style: { fontFamily: 'inherit' } }} />
      <UpdatePrompt />
      <span className="sr-only" aria-live="polite">{lang === 'ta' ? 'தமிழ்' : ''}</span>
    </>
  )
}

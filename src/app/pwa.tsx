import { useEffect, useState, useSyncExternalStore } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Download, RefreshCw, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { useT } from '@/i18n'

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: InstallEvent | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallEvent; emit() })
window.addEventListener('appinstalled', () => { deferred = null; emit() })

const subscribeOnline = (cb: () => void) => {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => { window.removeEventListener('online', cb); window.removeEventListener('offline', cb) }
}
const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)

export function OfflineIndicator() {
  const t = useT()
  if (useOnline()) return null
  return (
    <span role="status" className="inline-flex items-center gap-1.5 rounded-lg bg-warning/15 px-2 py-1 text-xs font-semibold text-warning">
      <WifiOff size={13} /> {t('Offline')}<span className="max-lg:sr-only"> · {t('changes are saved on this device')}</span>
    </span>
  )
}

export function InstallButton() {
  const t = useT()
  const [guide, setGuide] = useState(false)
  const [, force] = useState(0)
  useEffect(() => {
    const l = () => force((n) => n + 1)
    listeners.add(l)
    return () => { listeners.delete(l) }
  }, [])
  if (window.matchMedia?.('(display-mode: standalone)').matches) return <p className="text-sm text-success">{t('BuildOne is installed on this device.')}</p>
  return (
    <>
      <Button variant="navy" onClick={async () => {
        if (!deferred) return setGuide(true)
        await deferred.prompt()
        await deferred.userChoice
        deferred = null
        emit()
      }}>
        <Download size={17} /> {t('Install Application')}
      </Button>
      {guide && (
        <Modal open onClose={() => setGuide(false)} title="Install Application" variant="sheet">
          <ul className="space-y-3 text-sm">
            <li><b>Android (Chrome):</b> open the ⋮ menu and choose “Install app” or “Add to Home screen”.</li>
            <li><b>iPhone / iPad (Safari):</b> tap the Share button, then “Add to Home Screen”.</li>
            <li><b>Windows / Mac (Chrome or Edge):</b> click the install icon at the right of the address bar.</li>
            <li className="text-muted">Installation needs the production build served over HTTPS or localhost. It is not available from the development server.</li>
          </ul>
        </Modal>
      )}
    </>
  )
}

export function UpdatePrompt() {
  const t = useT()
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW({ onRegisterError: (e) => console.warn('Service worker registration failed', e) })
  if (!needRefresh) return null
  return (
    <div role="status" className="card fixed right-3 bottom-24 left-3 z-[60] flex flex-wrap items-center gap-3 p-3 shadow-xl md:bottom-4 md:left-auto md:w-96">
      <RefreshCw size={18} className="text-accent" />
      <p className="min-w-0 flex-1 text-sm font-medium">{t('A new version of BuildOne is available.')}</p>
      <Button size="sm" onClick={() => setNeedRefresh(false)}>{t('Later')}</Button>
      <Button size="sm" variant="primary" onClick={() => void updateServiceWorker(true)}>{t('Update')}</Button>
    </div>
  )
}

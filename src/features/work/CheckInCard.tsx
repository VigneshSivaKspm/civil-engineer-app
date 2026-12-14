import { useEffect, useState } from 'react'
import { LogIn, LogOut, MapPin, QrCode, Camera } from 'lucide-react'
import { toast } from 'sonner'
import type { Attendance, FileRef } from '@/types'
import { Button, Card, StatusBadge } from '@/components/ui'
import { FileUploader } from '@/components/ui/fields'
import { Modal } from '@/components/ui/Modal'
import { run } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { checkIn, checkOut } from '@/store/actions'
import { hoursBetween } from '@/services/attendance'
import { fmtDate, nowTime, today } from '@/utils/format'
import { useScope } from '../scope'

export function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])
  return now
}

export function CheckInCard() {
  const t = useT()
  const now = useNow()
  const { db, user, projects } = useScope()
  const employeeId = user.employeeId!
  const todays = db.attendance.filter((a) => a.employeeId === employeeId && a.date === today())
  const open = todays.find((a) => a.checkIn && !a.checkOut)
  const sites = projects.filter((p) => p.status !== 'Completed')
  const [site, setSite] = useState('')
  const projectId = site || open?.projectId || sites[0]?.id || ''
  const [mode, setMode] = useState<'selfie' | 'qr' | null>(null)
  const [selfie, setSelfie] = useState<FileRef[]>([])
  const [code, setCode] = useState('')
  const [locating, setLocating] = useState(false)
  const worked = todays.reduce((a, r) => a + (r.checkOut ? r.hours : r.checkIn ? hoursBetween(r.checkIn, nowTime()) : 0), 0)

  const start = async (method: Attendance['method'], location?: string, photo?: FileRef) => {
    await run(() => checkIn(employeeId, projectId, method, location, photo), 'Checked in')
  }
  const gps = () => {
    if (!navigator.geolocation) return toast.error(t('Location is not available in this browser. Use manual check-in.'))
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        void start('GPS', `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)} (unverified)`)
      },
      (error) => {
        setLocating(false)
        toast.error(t(error.code === error.PERMISSION_DENIED ? 'Location permission was denied. Use manual check-in.' : 'Location could not be read. Use manual check-in.'))
      },
      { timeout: 10_000 },
    )
  }

  return (
    <Card className="!p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm text-muted">{now.toLocaleDateString('en-IN', { weekday: 'long' })}, {fmtDate(today())}</p>
          <p className="num text-3xl font-bold">{now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted">{t("Today's working hours")}</p>
          <p className="num text-xl font-bold">{worked.toFixed(1)} h</p>
        </div>
      </div>
      <label className="mt-3 block text-[13px] font-semibold">
        {t('Current site')}
        <select className="field mt-1" value={projectId} disabled={!!open} onChange={(e) => setSite(e.target.value)}>
          {sites.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      {todays.map((a) => (
        <p key={a.id} className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <StatusBadge status={a.status} />
          <span className="num">{a.checkIn ?? '—'} → {a.checkOut ?? '…'}</span>
          <span className="text-muted">{a.method} · {t(a.approval)}</span>
        </p>
      ))}
      {open ? (
        <Button variant="danger" className="mt-3 min-h-14 w-full !text-base" onClick={() => void run(() => checkOut(open.id), 'Checked out')}><LogOut size={20} />{t('Check Out')}</Button>
      ) : (
        <>
          <Button variant="success" className="mt-3 min-h-14 w-full !text-base" disabled={!projectId} onClick={() => void start('Manual')}><LogIn size={20} />{t('Check In')}</Button>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <Button size="sm" loading={locating} onClick={gps}><MapPin size={14} />GPS</Button>
            <Button size="sm" onClick={() => setMode('selfie')}><Camera size={14} />{t('Selfie')}</Button>
            <Button size="sm" onClick={() => setMode('qr')}><QrCode size={14} />QR</Button>
          </div>
          <p className="mt-1.5 text-xs text-muted">{t('GPS, selfie and QR are demonstrations. They record information but do not verify identity or location.')}</p>
        </>
      )}

      {mode === 'selfie' && (
        <Modal open onClose={() => setMode(null)} title="Selfie check-in (demo)" variant="sheet"
          footer={<Button variant="success" disabled={!selfie.length} onClick={() => { setMode(null); void start('Selfie', undefined, selfie[0]); setSelfie([]) }}>{t('Check In')}</Button>}>
          <p className="mb-2 text-sm text-muted">{t('The camera opens only when you tap below. The photo is stored on this device and is not face-verified. You can also use normal check-in.')}</p>
          <FileUploader single accept="image" capture="user" label="Take or choose photo" value={selfie} onChange={setSelfie} />
        </Modal>
      )}
      {mode === 'qr' && (
        <Modal open onClose={() => setMode(null)} title="QR check-in (demo)" variant="sheet"
          footer={<Button variant="success" onClick={() => {
            const p = db.projects.find((x) => x.id === projectId)
            if (code.trim().toUpperCase() !== p?.code) return toast.error(t('The code does not match this site'))
            setMode(null)
            setCode('')
            void start('QR')
          }}>{t('Check In')}</Button>}>
          <p className="mb-2 text-sm text-muted">{t('No camera scanning in this demo. Type the code printed under the site QR board.')} <b>{db.projects.find((x) => x.id === projectId)?.code}</b></p>
          <input className="field" value={code} onChange={(e) => setCode(e.target.value)} placeholder="BLD-001" aria-label={t('Site code')} />
        </Modal>
      )}
    </Card>
  )
}

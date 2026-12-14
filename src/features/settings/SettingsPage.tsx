import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, LogOut, Pencil, RotateCcw, Upload } from 'lucide-react'
import { toast } from 'sonner'
import type { Settings } from '@/types'
import { Button, Card, KeyValues, Media, PageHeader, ProgressBar, Section, Tabs } from '@/components/ui'
import { askConfirm, openForm, run } from '@/components/ui/dialogs'
import type { Field, Values } from '@/components/ui/SchemaForm'
import { InstallButton } from '@/app/pwa'
import { SwitchAccount } from '@/app/SwitchAccount'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { useSession } from '@/store/session'
import { useUI, type Lang, type Theme } from '@/store/ui'
import { createBackup, parseBackup } from '@/services/backup'
import { clearFiles, downloadBlob, exportFiles, importFiles } from '@/services/storage/files'
import { totalWeight, weightsValid } from '@/services/progress'
import { PERMISSIONS, PERMISSION_LABELS, WEEKDAYS } from '@/data/constants'
import { fileSize, today } from '@/utils/format'
import { useScope } from '../scope'
import { notificationPrefs } from '../comms/NotificationsPage'

const companyFields: Field[] = [
  { name: 'logo', label: 'Company logo', type: 'files' },
  { name: 'name', label: 'Company name', required: true },
  { name: 'owner', label: 'Owner name', required: true },
  { name: 'address', label: 'Address', required: true, full: true },
  { name: 'phone', label: 'Mobile number', type: 'tel', required: true },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'website', label: 'Website' },
  { name: 'gstin', label: 'GSTIN' },
  { name: 'paymentInfo', label: 'Payment information', type: 'textarea' },
  { name: 'quotationTerms', label: 'Quotation terms', type: 'textarea' },
  { name: 'invoiceFooter', label: 'Invoice footer', full: true },
]
const workFields: Field[] = [
  { name: 'workStart', label: 'Work starts', type: 'time', required: true },
  { name: 'workEnd', label: 'Work ends', type: 'time', required: true },
  { name: 'weeklyHoliday', label: 'Weekly holiday', type: 'select', options: WEEKDAYS, required: true },
  { name: 'hoursPerDay', label: 'Standard hours per day', type: 'number', required: true, min: 1, max: 16 },
  { name: 'overtimeMultiplier', label: 'Overtime multiplier', type: 'number', required: true, min: 1, help: 'Used as a guide for new employees' },
  { name: 'prorationDays', label: 'Days used to pro-rate monthly salary', type: 'number', required: true, min: 1, max: 31 },
]

function Row({ label, children }: { label: string; children: ReactNode }) {
  const t = useT()
  return <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2.5 last:border-0"><span className="text-sm font-medium">{t(label)}</span>{children}</div>
}

export function AppearanceSettings() {
  const t = useT()
  const { theme, lang, setTheme, setLang } = useUI()
  return (
    <>
      <Row label="Theme">
        <Tabs<Theme> value={theme} onChange={setTheme} tabs={[{ id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }, { id: 'system', label: 'System' }]} />
      </Row>
      <Row label="Language">
        <Tabs<Lang> value={lang} onChange={setLang} tabs={[{ id: 'en', label: 'English' }, { id: 'ta', label: 'தமிழ்' }]} />
      </Row>
      <p className="pt-2 text-xs text-muted">{t('Names, notes and other text you typed are not translated.')}</p>
    </>
  )
}

function editList(title: string, items: string[], onSave: (list: string[]) => void) {
  openForm({
    title,
    fields: [{ name: 'list', label: 'One per line', type: 'textarea', required: true }],
    initial: { list: items.join('\n') },
    onSubmit: (v) => {
      const list = [...new Set(String(v.list).split('\n').map((s) => s.trim()).filter(Boolean))]
      if (!list.length) return 'Keep at least one entry'
      onSave(list)
    },
  })
}

function DataTab() {
  const t = useT()
  const navigate = useNavigate()
  const db = useDb((s) => s.db)
  const logout = useSession((s) => s.logout)
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null)
  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => setUsage({ used: e.usage ?? 0, quota: e.quota ?? 0 }))
  }, [db])
  const records = new Blob([JSON.stringify(db)]).size

  const exportData = async (withFiles: boolean) => {
    const backup = createBackup(db, withFiles ? await exportFiles() : undefined)
    downloadBlob(new Blob([JSON.stringify(backup)], { type: 'application/json' }), `buildone-backup-${today()}${withFiles ? '-with-files' : ''}.json`)
  }
  const importData = async (file: File) => {
    const parsed = parseBackup(await file.text())
    if ('error' in parsed) return void toast.error(parsed.error)
    askConfirm({
      title: 'Replace current data?',
      body: `The backup has ${parsed.backup.db.projects.length} buildings and ${parsed.backup.files?.length ?? 0} files. Everything currently stored will be replaced.`,
      confirmLabel: 'Import', danger: true, success: 'Backup imported',
      onConfirm: async () => {
        // Files first: if they fail, the current records are left as they are.
        await importFiles(parsed.backup.files ?? [])
        useDb.getState().replace(parsed.backup.db)
      },
    })
  }
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Section title="Storage usage">
        <KeyValues items={[['Records', fileSize(records)], ['Total used by this app', usage ? fileSize(usage.used) : '—'], ['Available to this app', usage ? fileSize(usage.quota) : '—']]} />
        {usage && usage.quota > 0 && <div className="mt-2"><ProgressBar value={(usage.used / usage.quota) * 100} label="Storage used" /></div>}
        <p className="mt-2 text-xs text-muted">{t('Data lives only in this browser. Clearing site data deletes it, so export a backup regularly.')}</p>
      </Section>
      <Section title="Backup">
        <div className="grid gap-2">
          <Button onClick={() => void run(() => exportData(false), 'Backup downloaded')}><Download size={16} />{t('Export records (JSON)')}</Button>
          <Button onClick={() => void run(() => exportData(true), 'Backup downloaded')}><Download size={16} />{t('Export full backup with files')}</Button>
          <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-surface2 has-focus-visible:outline-2 has-focus-visible:outline-accent">
            <Upload size={16} />{t('Import backup')}
            <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run(() => importData(f)) }} />
          </label>
        </div>
      </Section>
      <Section title="Reset">
        <p className="mb-2 text-sm text-muted">{t('Deletes everything you added and restores the original demo records.')}</p>
        <Button variant="danger" onClick={() => askConfirm({
          title: 'Reset demo data?', body: 'All changes, uploads and new records on this device will be permanently deleted.', confirmLabel: 'Reset Demo Data', danger: true, success: 'Demo data restored',
          onConfirm: async () => { await clearFiles(); useDb.getState().reset() },
        })}><RotateCcw size={16} />{t('Reset Demo Data')}</Button>
      </Section>
      <Section title="Switch Demo Account">
        <SwitchAccount />
        <Button className="mt-2 w-full" onClick={() => { logout(); navigate('/login') }}><LogOut size={16} />{t('Logout')}</Button>
      </Section>
    </div>
  )
}

export default function SettingsPage() {
  const t = useT()
  const { db } = useScope()
  const [tab, setTab] = useState<'company' | 'app' | 'employee' | 'project' | 'data'>('company')
  const s = db.settings
  const save = (patch: Partial<Settings>) => useDb.getState().setSettings(patch)

  const editCompany = () => openForm({ title: 'Company settings', fields: companyFields, initial: s.company as unknown as Values, wide: true, onSubmit: (v) => save({ company: v as unknown as Settings['company'] }) })
  const editWork = () => openForm({
    title: 'Employee settings', fields: workFields, initial: s.work as unknown as Values,
    onSubmit: (v) => { if (String(v.workEnd) <= String(v.workStart)) return 'Work end must be after work start'; save({ work: v as unknown as Settings['work'] }) },
  })
  const editPreset = (name: string) => openForm({
    title: `Permissions · ${name}`,
    fields: [{ name: 'perms', label: 'Permissions', type: 'multiselect', options: PERMISSIONS.map((p) => ({ value: p, label: PERMISSION_LABELS[p] })) }],
    initial: { perms: s.presets[name] },
    onSubmit: (v) => save({ presets: { ...s.presets, [name]: v.perms as string[] } }),
  })
  const editStages = () => openForm({
    title: 'Default construction stages',
    description: 'One stage per line as "name | weight". Weights must total 100.',
    fields: [{ name: 'list', label: 'Stages', type: 'textarea', required: true }],
    initial: { list: s.stageTemplate.map((x) => `${x.title} | ${x.weight}`).join('\n') },
    onSubmit: (v) => {
      const list = String(v.list).split('\n').filter((l) => l.trim()).map((l) => { const [title, w] = l.split('|'); return { title: title.trim(), weight: Number(w) } })
      if (list.some((x) => !x.title || !(x.weight >= 0))) return 'Each line needs a name and a weight'
      if (!weightsValid(list)) return `Weights add up to ${totalWeight(list)}, not 100`
      save({ stageTemplate: list })
    },
  })
  const editMilestones = () => openForm({
    title: 'Payment milestone template',
    description: 'One per line as "name | percent | linked stage". Percentages must total 100.',
    fields: [{ name: 'list', label: 'Milestones', type: 'textarea', required: true }],
    initial: { list: s.milestoneTemplate.map((x) => `${x.title} | ${x.percent} | ${x.stageTitle}`).join('\n') },
    onSubmit: (v) => {
      const list = String(v.list).split('\n').filter((l) => l.trim()).map((l) => { const [title, p, stage] = l.split('|'); return { title: title.trim(), percent: Number(p), stageTitle: (stage ?? '').trim() } })
      if (list.some((x) => !x.title || !(x.percent > 0))) return 'Each line needs a name and a percentage'
      const sum = totalWeight(list.map((x) => ({ weight: x.percent })))
      if (sum !== 100) return `Percentages add up to ${sum}, not 100`
      save({ milestoneTemplate: list })
    },
  })

  return (
    <div className="page-in">
      <PageHeader title="Settings" />
      <Tabs className="mb-3 max-w-2xl" value={tab} onChange={setTab} tabs={[{ id: 'company', label: 'Company' }, { id: 'app', label: 'Application' }, { id: 'employee', label: 'Employee' }, { id: 'project', label: 'Project' }, { id: 'data', label: 'Demo Data' }]} />
      {tab === 'company' && (
        <Card>
          <div className="mb-3 flex items-center justify-between gap-2">
            {s.company.logo?.[0] ? <Media src={`file:${s.company.logo[0].id}`} alt={t('Company logo')} className="size-14 rounded-xl object-contain" /> : <span />}
            <Button onClick={editCompany}><Pencil size={16} />{t('Edit')}</Button>
          </div>
          <KeyValues items={[['Company name', s.company.name], ['Owner name', s.company.owner], ['Address', s.company.address], ['Mobile number', s.company.phone], ['Email', s.company.email], ['Website', s.company.website], ['GSTIN', s.company.gstin], ['Payment information', s.company.paymentInfo], ['Quotation terms', s.company.quotationTerms], ['Invoice footer', s.company.invoiceFooter]]} />
        </Card>
      )}
      {tab === 'app' && (
        <div className="grid gap-3 lg:grid-cols-2">
          <Card>
            <AppearanceSettings />
            <Row label="Date format">
              <select className="field !w-auto" aria-label={t('Date format')} value={s.app.dateFormat} onChange={(e) => save({ app: { ...s.app, dateFormat: e.target.value } })}>
                <option value="dd MMM yyyy">14 Dec 2026</option><option value="dd/MM/yyyy">14/12/2026</option><option value="yyyy-MM-dd">2026-12-14</option>
              </select>
            </Row>
            <Row label="Currency formatting">
              <select className="field !w-auto" aria-label={t('Currency formatting')} value={s.app.grouping} onChange={(e) => save({ app: { ...s.app, grouping: e.target.value as 'indian' } })}>
                <option value="indian">₹12,34,567</option><option value="international">₹1,234,567</option>
              </select>
            </Row>
            <Row label="Measurement unit">
              <select className="field !w-auto" aria-label={t('Measurement unit')} value={s.app.units} onChange={(e) => save({ app: { ...s.app, units: e.target.value } })}>
                <option value="Sqft">Sqft</option><option value="Sqm">Sqm</option>
              </select>
            </Row>
            <Row label="Notification preferences"><Button size="sm" onClick={notificationPrefs}>{t('Edit')}</Button></Row>
          </Card>
          <Section title="Install Application"><p className="mb-2 text-sm text-muted">{t('Install BuildOne to open it like an app and use it offline.')}</p><InstallButton /></Section>
        </div>
      )}
      {tab === 'employee' && (
        <div className="grid gap-3 lg:grid-cols-2">
          <Section title="Working hours and salary" action={<Button size="sm" onClick={editWork}>{t('Edit')}</Button>}>
            <KeyValues items={[['Work starts', s.work.workStart], ['Work ends', s.work.workEnd], ['Weekly holiday', t(s.work.weeklyHoliday)], ['Standard hours per day', s.work.hoursPerDay], ['Overtime multiplier', s.work.overtimeMultiplier], ['Proration days', s.work.prorationDays]]} />
          </Section>
          <Section title="Permission presets">
            {Object.entries(s.presets).map(([name, perms]) => (
              <div key={name} className="flex items-center justify-between gap-2 border-b border-line py-2 last:border-0">
                <span className="min-w-0"><span className="block text-sm font-semibold">{name}</span><span className="text-xs text-muted">{perms.length} {t('permissions')}</span></span>
                <Button size="sm" onClick={() => editPreset(name)}>{t('Edit')}</Button>
              </div>
            ))}
          </Section>
        </div>
      )}
      {tab === 'project' && (
        <Card>
          <Row label="Default construction stages"><span className="flex items-center gap-2 text-sm text-muted">{s.stageTemplate.length} {t('stages')}<Button size="sm" onClick={editStages}>{t('Edit')}</Button></span></Row>
          <Row label="Payment milestone template"><span className="flex items-center gap-2 text-sm text-muted">{s.milestoneTemplate.length} {t('milestones')}<Button size="sm" onClick={editMilestones}>{t('Edit')}</Button></span></Row>
          <Row label="Material units"><span className="flex items-center gap-2 text-sm text-muted">{s.materialUnits.length}<Button size="sm" onClick={() => editList('Material units', s.materialUnits, (materialUnits) => save({ materialUnits }))}>{t('Edit')}</Button></span></Row>
          <Row label="Expense categories"><span className="flex items-center gap-2 text-sm text-muted">{s.expenseCategories.length}<Button size="sm" onClick={() => editList('Expense categories', s.expenseCategories, (expenseCategories) => save({ expenseCategories }))}>{t('Edit')}</Button></span></Row>
        </Card>
      )}
      {tab === 'data' && <DataTab />}
    </div>
  )
}

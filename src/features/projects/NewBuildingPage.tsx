import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { FileRef, Project } from '@/types'
import { Button, Card, IconButton, KeyValues, PageHeader } from '@/components/ui'
import { FileUploader } from '@/components/ui/fields'
import { fromFormValues, SchemaForm, type Field, type Values } from '@/components/ui/SchemaForm'
import { askConfirm } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { getDb, useDb } from '@/store/db'
import { createProject } from '@/store/actions'
import { totalWeight, weightsValid } from '@/services/progress'
import { percentOf } from '@/services/finance'
import { CONTRACT_TYPES, WEEKDAYS } from '@/data/constants'
import { cn, daysFromToday, inr, today } from '@/utils/format'
import { buildingBasicFields, customerOptions, employeeOptions } from '../forms'

const money = (name: string, label: string, help?: string): Field => ({ name, label, type: 'money', help })
const STEPS: { title: string; fields: Field[] }[] = [
  { title: 'Basic details', fields: buildingBasicFields },
  {
    title: 'Location and specifications',
    fields: [
      { name: 'address', label: 'Site address', required: true, full: true },
      { name: 'city', label: 'City', required: true },
      { name: 'district', label: 'District', required: true },
      { name: 'pin', label: 'PIN code' },
      { name: 'lat', label: 'Latitude', type: 'number', min: -90, max: 90 },
      { name: 'lng', label: 'Longitude', type: 'number', min: -180, max: 180 },
      { name: 'areaUnit', label: 'Measurement unit', type: 'select', options: ['Sqft', 'Sqm'], required: true },
      { name: 'landArea', label: 'Land area', type: 'number', required: true },
      { name: 'builtUpArea', label: 'Built-up area', type: 'number', required: true, min: 1 },
      { name: 'floors', label: 'Number of floors', type: 'number', required: true },
      { name: 'rooms', label: 'Number of rooms', type: 'number' },
      { name: 'specifications', label: 'Building specifications', type: 'textarea' },
    ],
  },
  {
    title: 'Contract and finance',
    fields: [
      { name: 'contractType', label: 'Contract type', type: 'select', options: CONTRACT_TYPES, required: true },
      money('ratePerSqft', 'Rate per square foot (₹)'),
      money('contractValue', 'Contract value (₹)', 'Leave blank to use rate × built-up area'),
      money('materialBudget', 'Material budget (₹)', 'Blank = 48% of contract'),
      money('labourBudget', 'Labour budget (₹)', 'Blank = 24% of contract'),
      money('machineryBudget', 'Machinery budget (₹)', 'Blank = 5% of contract'),
      money('otherBudget', 'Other budget (₹)', 'Blank = 5% of contract'),
      money('advance', 'Advance payment (₹)', 'Blank = 10% of contract'),
      money('estimatedProfit', 'Estimated profit (₹)', 'Blank = 18% of contract'),
      { name: 'schedule', label: 'Payment schedule', type: 'select', options: ['Milestone based', 'Single payment on completion'], required: true },
    ],
  },
  {
    title: 'Team and schedule',
    fields: [
      { name: 'startDate', label: 'Start date', type: 'date', required: true },
      { name: 'endDate', label: 'Expected completion date', type: 'date', required: true },
      { name: 'supervisorId', label: 'Site supervisor', type: 'select', options: () => employeeOptions(), required: true, full: true },
      { name: 'employeeIds', label: 'Assigned employees', type: 'multiselect', options: () => employeeOptions() },
      { name: 'subcontractorIds', label: 'Assigned subcontractors', type: 'multiselect', options: () => getDb().subcontractors.map((s) => ({ value: s.id, label: `${s.name} · ${s.trade}` })) },
      { name: 'workingDays', label: 'Working days', type: 'multiselect', options: WEEKDAYS, required: true },
    ],
  },
]

export default function NewBuildingPage() {
  const t = useT()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const settings = useDb((s) => s.db.settings)
  const [step, setStep] = useState(0)
  const [data, setData] = useState<Values>(() => ({
    customerId: params.get('customer') ?? '', type: 'Independent House', areaUnit: settings.app.units, floors: 1, contractType: 'Full Construction', schedule: 'Milestone based',
    startDate: today(), endDate: daysFromToday(240), workingDays: WEEKDAYS.slice(0, 6), employeeIds: [], subcontractorIds: [],
  }))
  const [stages, setStages] = useState(() => settings.stageTemplate.map((s) => ({ ...s })))
  const [milestones, setMilestones] = useState(() => settings.milestoneTemplate.map((m) => ({ ...m })))
  const [agreement, setAgreement] = useState<FileRef[]>([])
  const [saving, setSaving] = useState(false)
  const draft = useRef<Values>({})
  const onValues = useCallback((v: Values) => { draft.current = v }, [])
  const dirty = step > 0 || !!data.name

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const keep = () => setData((d) => ({ ...d, ...draft.current }))
  const goBack = () => { keep(); draft.current = {}; setStep(step - 1) }
  const cancel = () => askConfirm({ title: 'Discard changes?', body: 'The building has not been saved.', confirmLabel: 'Discard', danger: true, onConfirm: () => navigate('/engineer/buildings') })
  const next = (values: Values) => {
    const merged = { ...data, ...values }
    if (step === 2) {
      const value = Number(merged.contractValue) || Number(merged.ratePerSqft) * Number(merged.builtUpArea)
      if (!(value > 0)) return toast.error(t('Enter a contract value or a rate per square foot'))
    }
    if (step === 3 && String(merged.endDate) <= String(merged.startDate)) return toast.error(t('Completion date must be after the start date'))
    setData(merged)
    draft.current = {}
    setStep(step + 1)
  }

  const contract = Number(data.contractValue) || Number(data.ratePerSqft) * Number(data.builtUpArea) || 0
  const weight = totalWeight(stages)
  const milestoneTotal = totalWeight(milestones.map((m) => ({ weight: m.percent })))
  const move = (i: number, d: number) => {
    const copy = [...stages]
    ;[copy[i], copy[i + d]] = [copy[i + d], copy[i]]
    setStages(copy)
  }

  const save = () => {
    if (!weightsValid(stages)) return toast.error(t('Stage weights must add up to 100%'))
    if (stages.some((s) => !s.title.trim())) return toast.error(t('Every stage needs a name'))
    if (data.schedule === 'Milestone based' && milestoneTotal !== 100) return toast.error(t('Milestone percentages must add up to 100%'))
    setSaving(true)
    const typed = fromFormValues(STEPS.flatMap((s) => s.fields), data as Values) as Record<string, never> & Values
    const or = (v: unknown, fallback: number) => Number(v) || fallback
    const value = contract
    const { schedule, estimatedProfit, ...rest } = typed
    const project = createProject(
      {
        ...(rest as unknown as Project),
        lat: Number(data.lat) || undefined, lng: Number(data.lng) || undefined,
        ratePerSqft: or(data.ratePerSqft, Math.round(value / Number(data.builtUpArea))),
        contractValue: value,
        materialBudget: or(data.materialBudget, percentOf(value, 48)),
        labourBudget: or(data.labourBudget, percentOf(value, 24)),
        machineryBudget: or(data.machineryBudget, percentOf(value, 5)),
        otherBudget: or(data.otherBudget, percentOf(value, 5)),
        advance: or(data.advance, percentOf(value, 10)),
        estimatedCost: value - or(estimatedProfit, percentOf(value, 18)),
        image: String(data.image ?? ''),
        status: String(data.startDate) > today() ? 'Upcoming' : 'Ongoing',
        agreement,
      },
      stages,
      schedule === 'Milestone based' ? milestones : [{ title: 'Full payment on completion', percent: 100, stageTitle: stages[stages.length - 1].title }],
    )
    agreement.forEach((file) => useDb.getState().add('documents', { projectId: project.id, folder: 'Agreements', name: file.name, file, versions: [], customerVisible: true, employeeVisible: false }))
    toast.success(t('Building added'))
    navigate(`/engineer/buildings/${project.id}`, { replace: true })
  }

  const titles = [...STEPS.map((s) => s.title), 'Construction plan']
  return (
    <div className="page-in mx-auto max-w-3xl">
      <PageHeader title="Add Building" subtitle={`${t('Step')} ${step + 1} / 5 · ${t(titles[step])}`} crumbs={[{ label: 'Buildings', to: '/engineer/buildings' }, { label: 'Add Building' }]} />
      <ol className="mb-4 flex gap-1.5" aria-label="Progress">
        {titles.map((title, i) => <li key={title} aria-current={i === step ? 'step' : undefined} className={cn('h-1.5 flex-1 rounded-full', i <= step ? 'bg-accent' : 'bg-line')}><span className="sr-only">{title}</span></li>)}
      </ol>

      {step < 4 ? (
        <Card>
          <SchemaForm key={step} id="wizard" fields={step === 0 ? STEPS[0].fields.map((f) => (f.name === 'customerId' ? { ...f, options: () => customerOptions() } : f)) : STEPS[step].fields} initial={data} onSubmit={next} onValues={onValues} />
        </Card>
      ) : (
        <div className="space-y-3">
          <Card>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{t('Construction Stages')}</h2>
              <span className={cn('num text-sm font-bold', weight === 100 ? 'text-success' : 'text-danger')} role="status">{t('Total weight')}: {weight}%</span>
            </div>
            <div className="mb-2 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setStages(settings.stageTemplate.map((s) => ({ ...s })))}>{t('Full construction template')}</Button>
              <Button size="sm" onClick={() => setStages([{ title: 'Site Inspection', weight: 5 }, { title: 'Demolition', weight: 15 }, { title: 'Civil Work', weight: 35 }, { title: 'Electrical Fittings', weight: 15 }, { title: 'Interior Work', weight: 25 }, { title: 'Final Handover', weight: 5 }])}>{t('Interior / renovation template')}</Button>
            </div>
            <ul className="space-y-1.5">
              {stages.map((s, i) => (
                <li key={i} className="flex items-center gap-1">
                  <input aria-label={`Stage ${i + 1} name`} className="field min-w-0 flex-1" value={s.title} onChange={(e) => setStages(stages.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))} />
                  <input aria-label={`Stage ${i + 1} weight`} type="number" min="0" step="any" className="field !w-20 shrink-0" value={s.weight} onChange={(e) => setStages(stages.map((x, k) => (k === i ? { ...x, weight: Number(e.target.value) } : x)))} />
                  <IconButton label="Move up" className="max-sm:hidden" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={15} /></IconButton>
                  <IconButton label="Move down" disabled={i === stages.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></IconButton>
                  <IconButton label="Remove stage" onClick={() => setStages(stages.filter((_, k) => k !== i))}><Trash2 size={15} /></IconButton>
                </li>
              ))}
            </ul>
            <Button className="mt-2" size="sm" onClick={() => setStages([...stages, { title: '', weight: 0 }])}><Plus size={15} />{t('Add stage')}</Button>
          </Card>
          {data.schedule === 'Milestone based' && (
            <Card>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-semibold">{t('Payment milestones')}</h2>
                <span className={cn('num text-sm font-bold', milestoneTotal === 100 ? 'text-success' : 'text-danger')}>{milestoneTotal}%</span>
              </div>
              <ul className="space-y-1.5">
                {milestones.map((m, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{t(m.title)}</span><span className="num text-xs text-muted">{inr(percentOf(contract, m.percent))}</span></span>
                    <input aria-label={`${m.title} percentage`} type="number" min="0" className="field !w-20" value={m.percent} onChange={(e) => setMilestones(milestones.map((x, k) => (k === i ? { ...x, percent: Number(e.target.value) } : x)))} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <h2 className="mb-2 font-semibold">{t('Agreement')}</h2>
            <FileUploader value={agreement} onChange={setAgreement} label="Upload agreement" />
          </Card>
          <Card>
            <h2 className="mb-2 font-semibold">{t('Review')}</h2>
            <KeyValues items={[['Building name', String(data.name)], ['Customer', customerOptions().find((c) => c.value === data.customerId)?.label], ['Location', `${data.city}`], ['Built-up area', `${data.builtUpArea} ${data.areaUnit}`], ['Contract value', inr(contract)], ['Start date', String(data.startDate)], ['Expected completion', String(data.endDate)]]} />
          </Card>
        </div>
      )}

      <div className="sticky bottom-16 z-10 mt-3 flex justify-between gap-2 border-t border-line bg-bg py-3 md:bottom-0">
        <Button onClick={step === 0 ? cancel : goBack}>{t(step === 0 ? 'Cancel' : 'Back')}</Button>
        {step < 4 ? (
          <Button variant="primary" type="submit" form="wizard">{t('Next')}</Button>
        ) : (
          <Button variant="primary" onClick={save} loading={saving}><Check size={17} />{t('Save building')}</Button>
        )}
      </div>
    </div>
  )
}

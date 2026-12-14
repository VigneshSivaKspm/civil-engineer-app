import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Calculator as CalcIcon, Copy, RotateCcw, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ExportMenu } from '@/components/common/ExportMenu'
import { Button, Card, EmptyState, IconButton, PageHeader, Section } from '@/components/ui'
import { FormField } from '@/components/ui/fields'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { partyOf } from '@/store/session'
import { CALCULATORS, defaultValues, runCalculator, validateInputs, type CalcResult, type Calculator } from '@/services/calculators'
import { unitsOf, type Dimension } from '@/services/units'
import { cn, fmtDateTime, inr } from '@/utils/format'
import { useScope } from '../scope'

const show = (x: CalcResult) => (x.money ? inr(Math.round(x.value)) : `${x.value.toLocaleString('en-IN', { maximumFractionDigits: x.value !== 0 && Math.abs(x.value) < 1 ? 4 : 2 })} ${x.unit}`)

function CalcForm({ calc, initial }: { calc: Calculator; initial?: Record<string, string> }) {
  const t = useT()
  const { user } = useScope()
  const [values, setValues] = useState(() => initial ?? defaultValues(calc))
  const [touched, setTouched] = useState(!!initial)
  const error = validateInputs(calc, values)
  const results = error ? [] : runCalculator(calc, values)
  const text = () => [`BuildOne - ${calc.name} (planning estimate)`, ...calc.fields.map((f) => `${f.label}: ${values[f.key]}`), '', ...results.map((x) => `${x.label}: ${show(x)}`)].join('\n')
  const set = (key: string, value: string) => {
    setTouched(true)
    setValues((v) => {
      const next = { ...v, [key]: value }
      if (key === 'dimension') next.from = unitsOf(value as Dimension)[0]
      return next
    })
  }
  const input = (f: Calculator['fields'][number]) => {
    const options = calc.id === 'units' && f.key === 'from' ? unitsOf(values.dimension as Dimension) : f.options
    return (
      <FormField key={f.key} label={f.label} htmlFor={`c-${f.key}`}>
        {f.type === 'select' ? (
          <select id={`c-${f.key}`} className="field" value={values[f.key]} onChange={(e) => set(f.key, e.target.value)}>{options!.map((o) => <option key={o} value={o}>{t(o)}</option>)}</select>
        ) : (
          <input id={`c-${f.key}`} className="field" type="number" min="0" step="any" inputMode="decimal" value={values[f.key]} onChange={(e) => set(f.key, e.target.value)} />
        )}
      </FormField>
    )
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text())
      toast.success(t('Copied'))
    } catch (e) {
      console.warn(e)
      toast.error(t('Copying is not allowed by this browser'))
    }
  }
  const save = () => {
    useDb.getState().add('calculations', { calculator: calc.id, summary: results.slice(0, 2).map((x) => `${x.label}: ${show(x)}`).join(' · '), inputs: values, results: results.map((x) => ({ label: x.label, value: show(x) })) }, partyOf(user))
    toast.success(t('Saved'))
  }
  const assumptions = calc.fields.filter((f) => f.assumption)
  return (
    <div className="space-y-3">
      <Card>
        <h2 className="mb-3 text-lg font-bold">{t(calc.name)}</h2>
        <div className="grid grid-cols-2 gap-3">{calc.fields.filter((f) => !f.assumption).map(input)}</div>
        {assumptions.length > 0 && (
          <details className="mt-3"><summary className="min-h-10 text-sm font-semibold text-info">{t('Assumptions')}</summary><div className="mt-2 grid grid-cols-2 gap-3">{assumptions.map(input)}</div></details>
        )}
        <p className="mt-2 text-xs text-muted"><b>{t('Formula')}:</b> {calc.formula}</p>
      </Card>
      <Card>
        {error ? <p role={touched ? 'alert' : undefined} className={cn('text-sm', touched ? 'font-medium text-danger' : 'text-muted')}>{error}</p> : (
          <dl className="grid grid-cols-2 gap-3" aria-live="polite">
            {results.map((x) => <div key={x.label} className="rounded-xl bg-surface2 p-3"><dt className="text-xs text-muted">{t(x.label)}</dt><dd className="num text-lg font-bold break-words">{show(x)}</dd></div>)}
          </dl>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => { setValues(defaultValues(calc)); setTouched(false) }}><RotateCcw size={15} />{t('Reset')}</Button>
          <Button variant="primary" disabled={!!error} onClick={save}><Save size={15} />{t('Save')}</Button>
          <Button disabled={!!error} onClick={() => void copy()}><Copy size={15} />{t('Copy')}</Button>
          {!error && <ExportMenu build={() => ({ title: `${calc.name} estimate`, filename: `${calc.id}-estimate`, tables: [{ heading: 'Inputs', columns: ['Input', 'Value'], rows: calc.fields.map((f) => [f.label, values[f.key]]) }, { heading: 'Results', columns: ['Result', 'Value'], rows: results.map((x) => [x.label, show(x)]) }], notes: [calc.formula, 'Planning estimate only. Not a structural design.'] })} />}
        </div>
      </Card>
    </div>
  )
}

export default function CalculatorsPage() {
  const t = useT()
  const { db, user } = useScope()
  const [params, setParams] = useSearchParams()
  const calc = CALCULATORS.find((c) => c.id === params.get('tool')) ?? CALCULATORS[0]
  const [loaded, setLoaded] = useState<{ n: number; inputs?: Record<string, string> }>({ n: 0 })
  const history = db.calculations.filter((c) => c.createdBy === partyOf(user)).slice(0, 20)
  const choose = (id: string, inputs?: Record<string, string>) => {
    setLoaded((l) => ({ n: l.n + 1, inputs }))
    setParams({ tool: id }, { replace: true })
  }
  return (
    <div className="page-in">
      <PageHeader title="Calculators" subtitle={t('Planning estimates only. Confirm quantities and all structural details with a qualified engineer.')} />
      <div className="grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_300px]">
        <div>
          <select className="field lg:hidden" aria-label={t('Calculator')} value={calc.id} onChange={(e) => choose(e.target.value)}>
            {CALCULATORS.map((c) => <option key={c.id} value={c.id}>{t(c.name)}</option>)}
          </select>
          <nav aria-label={t('Calculators')} className="card hidden p-1.5 lg:block">
            {CALCULATORS.map((c) => (
              <button key={c.id} type="button" aria-current={c.id === calc.id} onClick={() => choose(c.id)} className={cn('flex min-h-10 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm font-medium', c.id === calc.id ? 'bg-navy text-white dark:bg-navy2' : 'hover:bg-surface2')}>
                <CalcIcon size={15} />{t(c.name)}
              </button>
            ))}
          </nav>
        </div>
        <CalcForm key={`${calc.id}-${loaded.n}`} calc={calc} initial={loaded.inputs} />
        <Section title="History" className="h-fit lg:col-start-2 xl:col-start-auto">
          {history.length === 0 ? <EmptyState title="Nothing here yet" hint="Saved results appear here." /> : (
            <ul className="divide-y divide-line">
              {history.map((h) => (
                <li key={h.id} className="flex items-center gap-1 py-1.5">
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => choose(h.calculator, h.inputs)}>
                    <span className="block text-sm font-semibold">{t(CALCULATORS.find((c) => c.id === h.calculator)?.name ?? h.calculator)}</span>
                    <span className="block text-xs break-words text-muted">{h.summary}</span>
                    <span className="text-[11px] text-muted">{fmtDateTime(h.createdAt)}</span>
                  </button>
                  <IconButton label="Delete" onClick={() => useDb.getState().remove('calculations', h.id)}><Trash2 size={15} /></IconButton>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  )
}

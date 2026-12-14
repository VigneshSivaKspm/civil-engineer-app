import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Building2, Check, Copy, FileDown, History, Send, X } from 'lucide-react'
import { toast } from 'sonner'
import type { LineItem, Quotation } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { ExportMenu } from '@/components/common/ExportMenu'
import { NoteHistory } from '@/components/common/shared'
import { Button, Card, ErrorState, PageHeader, Section, StatusBadge } from '@/components/ui'
import { Combobox, FormField } from '@/components/ui/fields'
import { askConfirm, run } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { getDb, useDb } from '@/store/db'
import { currentUser } from '@/store/session'
import { convertQuotation, duplicateQuotation, nextNumber } from '@/store/actions'
import { quoteTotals } from '@/services/finance'
import { downloadPdf, type DocumentSpec } from '@/services/reports/export'
import { daysFromToday, fmtDate, inr, num, nowISO } from '@/utils/format'
import { useScope } from '../scope'
import { customerOptions } from '../forms'
import { LineEditor } from './LineEditor'

const PACKAGES: Record<string, { rate: number; note: string }> = {
  Standard: { rate: 1850, note: 'Vitrified tiles, standard sanitary fittings, flush doors, emulsion paint.' },
  Premium: { rate: 2250, note: 'Large format tiles, branded fittings, teak main door, UPVC windows.' },
  Luxury: { rate: 2900, note: 'Granite and wood finishes, premium fittings, modular kitchen, false ceiling.' },
}

export function quotationSpec(q: Quotation): DocumentSpec {
  const c = getDb().customers.find((x) => x.id === q.customerId)
  const totals = quoteTotals(q)
  return {
    title: `Quotation ${q.number}${q.revision > 1 ? ` (Revision ${q.revision})` : ''}`, filename: q.number, signature: true,
    meta: [['Customer', `${c?.name ?? ''} · ${c?.phone ?? ''}`], ['Project', q.projectName], ['Package', `${q.package} - ${PACKAGES[q.package]?.note ?? ''}`], ['Built-up area', `${num(q.areaSqft)} sq.ft × ₹${num(q.ratePerSqft)}`], ['Valid until', fmtDate(q.validTill)]],
    tables: [
      { heading: 'Estimate', columns: ['Type', 'Description', 'Unit', 'Quantity', 'Rate (₹)', 'Amount (₹)'], rows: [['Construction', `${q.package} package (square-foot estimate)`, 'Sqft', q.areaSqft, q.ratePerSqft, totals.area], ...q.items.map((i) => [i.section, i.description, i.unit, i.qty, i.rate, i.qty * i.rate])] },
      { heading: 'Summary', columns: ['Item', 'Amount (₹)'], rows: [['Base amount', totals.base], [`Profit margin (${q.marginPct}%)`, totals.margin], ['Discount', -q.discount], [`Tax (${q.taxPct}%)`, totals.tax]], totals: ['Quotation total', totals.total] },
    ],
    notes: [`Terms and conditions:\n${q.terms}`, getDb().settings.company.paymentInfo],
  }
}

export function QuotationsPage() {
  const t = useT()
  const { db, customerName } = useScope()
  const navigate = useNavigate()
  return (
    <ResourcePage<Quotation>
      title="Quotations"
      rows={db.quotations}
      name={(q) => `${q.number} · ${q.projectName}`}
      sub={(q) => `${customerName(q.customerId)} · ${q.package}`}
      status={(q) => q.status}
      tabs={['Draft', 'Sent', 'Approved', 'Rejected', 'Converted']}
      columns={[
        { label: 'Customer', value: (q) => customerName(q.customerId) },
        { label: 'Area sq.ft', value: (q) => q.areaSqft, kind: 'number' },
        { label: 'Total', value: (q) => quoteTotals(q).total, kind: 'money' },
        { label: 'Valid until', value: (q) => q.validTill, kind: 'date' },
        { label: 'Revision', value: (q) => q.revision, kind: 'number' },
        { label: 'Status', value: (q) => q.status, kind: 'status' },
      ]}
      filters={[{ label: 'Package', get: (q) => q.package }, { label: 'Customer', get: (q) => customerName(q.customerId) }]}
      linkTo={(q) => `/engineer/quotations/${q.id}`}
      add={{ label: 'Create Quotation', onClick: () => navigate('/engineer/quotations/new') }}
      header={
        <div className="mb-3 grid gap-2 sm:grid-cols-3">
          {Object.entries(PACKAGES).map(([name, p]) => (
            <button key={name} type="button" onClick={() => navigate(`/engineer/quotations/new?package=${name}`)} className="card p-3.5 text-left hover:border-accent">
              <span className="flex items-baseline justify-between gap-2"><b>{t(name)}</b><span className="num text-sm font-bold text-accent-dark dark:text-accent">{inr(p.rate)}/sq.ft</span></span>
              <span className="mt-1 block text-xs text-muted">{p.note}</span>
            </button>
          ))}
        </div>
      }
    />
  )
}

export function QuotationEditor() {
  const { id } = useParams()
  const t = useT()
  const navigate = useNavigate()
  const { db } = useScope()
  const existing = db.quotations.find((q) => q.id === id)
  const pkg = new URLSearchParams(window.location.search).get('package') ?? 'Standard'
  const [form, setForm] = useState(() => ({
    customerId: existing?.customerId ?? '', projectName: existing?.projectName ?? '', package: existing?.package ?? pkg,
    areaSqft: existing?.areaSqft ?? 1000, ratePerSqft: existing?.ratePerSqft ?? PACKAGES[pkg]?.rate ?? 1850,
    items: existing?.items ?? ([] as LineItem[]), discount: existing?.discount ?? 0, taxPct: existing?.taxPct ?? 18, marginPct: existing?.marginPct ?? 0,
    terms: existing?.terms ?? db.settings.company.quotationTerms, validTill: existing?.validTill ?? daysFromToday(30),
  }))
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  if (id !== 'new' && !existing) return <ErrorState title="Quotation not found" message="It may have been removed." action={<Button onClick={() => navigate('/engineer/quotations')}>{t('Back')}</Button>} />

  const set = (patch: Partial<typeof form>) => { setForm((f) => ({ ...f, ...patch })); setDirty(true) }
  const totals = quoteTotals(form)
  const locked = existing?.status === 'Converted'

  const save = () => {
    if (!form.customerId || !form.projectName.trim()) return setError('Choose a customer and enter the project name')
    if (!(form.areaSqft > 0) && !form.items.length) return setError('Enter the area or add line items')
    setError('')
    const who = currentUser()?.name ?? 'System'
    if (existing) {
      const revising = existing.status !== 'Draft'
      useDb.getState().update('quotations', existing.id, { ...form, revision: existing.revision + (revising ? 1 : 0), status: revising ? 'Draft' : existing.status, history: [...existing.history, { at: nowISO(), by: who, text: revising ? `Revision ${existing.revision + 1} saved. Previous total ${inr(quoteTotals(existing).total)}` : 'Updated' }] })
    } else {
      const q = useDb.getState().add('quotations', { ...form, number: nextNumber('quotations', 'number', 'QT'), status: 'Draft', revision: 1, history: [{ at: nowISO(), by: who, text: 'Quotation prepared' }] })
      navigate(`/engineer/quotations/${q.id}`, { replace: true })
    }
    setDirty(false)
    toast.success(t('Saved'))
  }
  const setStatus = (status: Quotation['status']) => {
    useDb.getState().update('quotations', existing!.id, { status, history: [...existing!.history, { at: nowISO(), by: currentUser()?.name ?? 'System', text: `Marked ${status}` }] })
    toast.success(t('Saved'))
  }
  const numberInput = (key: 'areaSqft' | 'ratePerSqft' | 'discount' | 'taxPct' | 'marginPct', label: string) => (
    <FormField label={label}><input type="number" min="0" step="any" inputMode="decimal" className="field" aria-label={t(label)} disabled={locked} value={form[key] || ''} onChange={(e) => set({ [key]: Math.max(0, Number(e.target.value)) })} /></FormField>
  )

  return (
    <div className="page-in">
      <PageHeader title={existing ? existing.number : 'Create Quotation'} subtitle={existing ? `${t('Revision')} ${existing.revision}` : undefined} crumbs={[{ label: 'Quotations', to: '/engineer/quotations' }, { label: existing?.number ?? 'New' }]}
        actions={existing && <>
          <StatusBadge status={existing.status} />
          <ExportMenu build={() => quotationSpec(existing)} />
        </>} />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-3">
          <Section title="Customer and project">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Customer" required><Combobox label={t('Customer')} value={form.customerId} options={customerOptions()} onChange={(v) => set({ customerId: v })} /></FormField>
              <FormField label="Project name" required><input className="field" aria-label={t('Project name')} value={form.projectName} disabled={locked} onChange={(e) => set({ projectName: e.target.value })} /></FormField>
              <FormField label="Package"><select className="field" aria-label={t('Package')} value={form.package} disabled={locked} onChange={(e) => set({ package: e.target.value, ratePerSqft: PACKAGES[e.target.value].rate })}>{Object.keys(PACKAGES).map((p) => <option key={p}>{p}</option>)}</select></FormField>
              <FormField label="Valid until"><input type="date" className="field" aria-label={t('Valid until')} value={form.validTill} disabled={locked} onChange={(e) => set({ validTill: e.target.value })} /></FormField>
              {numberInput('areaSqft', 'Built-up area (sq.ft)')}
              {numberInput('ratePerSqft', 'Rate per sq.ft (₹)')}
            </div>
          </Section>
          <Section title="Line items">
            <LineEditor sections={['Material', 'Labour', 'Machinery', 'Custom']} items={form.items} onChange={(items) => set({ items })} />
          </Section>
          <Section title="Terms and conditions"><textarea className="field" rows={5} aria-label={t('Terms and conditions')} value={form.terms} disabled={locked} onChange={(e) => set({ terms: e.target.value })} /></Section>
        </div>
        <div className="space-y-3 lg:sticky lg:top-20 lg:self-start">
          <Card>
            <div className="grid grid-cols-3 gap-2">{numberInput('marginPct', 'Margin %')}{numberInput('taxPct', 'Tax %')}{numberInput('discount', 'Discount')}</div>
            <dl className="mt-3 space-y-1 text-sm">
              {([['Area estimate', totals.area], ['Line items', totals.lines], ['Profit margin', totals.margin], ['Discount', -form.discount], ['Tax', totals.tax]] as const).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{t(k)}</dt><dd className="num">{inr(v)}</dd></div>)}
              <div className="flex justify-between border-t border-line pt-2 text-lg font-bold"><dt>{t('Total')}</dt><dd className="num">{inr(totals.total)}</dd></div>
            </dl>
            {error && <p role="alert" className="mt-2 text-sm font-medium text-danger">{t(error)}</p>}
            {!locked && <Button variant="primary" className="mt-3 w-full" onClick={save}>{t(existing && existing.status !== 'Draft' ? 'Save as new revision' : 'Save quotation')}</Button>}
            {existing && !dirty && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button onClick={() => void run(() => downloadPdf(quotationSpec(existing)))}><FileDown size={15} />PDF</Button>
                <Button onClick={() => { const copy = duplicateQuotation(existing.id); navigate(`/engineer/quotations/${copy.id}`); toast.success(t('Copy created')) }}><Copy size={15} />{t('Duplicate')}</Button>
                {existing.status === 'Draft' && <Button variant="navy" onClick={() => setStatus('Sent')}><Send size={15} />{t('Mark sent')}</Button>}
                {existing.status === 'Sent' && <><Button variant="success" onClick={() => setStatus('Approved')}><Check size={15} />{t('Customer approved')}</Button><Button onClick={() => setStatus('Rejected')}><X size={15} />{t('Rejected')}</Button></>}
                {existing.status === 'Approved' && <Button variant="primary" className="col-span-2" onClick={() => askConfirm({ title: 'Convert to project?', body: 'A new building with the default construction stages and milestones will be created.', success: 'Project created', onConfirm: () => { const pid = convertQuotation(existing.id); navigate(`/engineer/buildings/${pid}`) } })}><Building2 size={15} />{t('Convert to project')}</Button>}
              </div>
            )}
            {existing && dirty && <p className="mt-2 text-xs text-warning">{t('Save your changes to export or change status.')}</p>}
          </Card>
          {existing && existing.history.length > 0 && <Card><p className="mb-1 flex items-center gap-1.5 text-sm font-bold"><History size={15} />{t('Revision history')}</p><NoteHistory notes={existing.history} title="" /></Card>}
        </div>
      </div>
    </div>
  )
}

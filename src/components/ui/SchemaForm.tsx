import { useEffect, useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { FileRef } from '@/types'
import { cn } from '@/utils/format'
import { useT } from '@/i18n'
import { CheckList, Combobox, FileUploader, FormField, ImageUploader, toOptions, type Option } from './fields'

export type Values = Record<string, unknown>
export interface Field {
  name: string
  label: string
  type?: 'text' | 'textarea' | 'number' | 'money' | 'date' | 'time' | 'select' | 'multiselect' | 'checkbox' | 'tel' | 'email' | 'password' | 'files' | 'media' | 'image' | 'lines'
  options?: Option[] | readonly string[] | ((values: Values) => Option[])
  required?: boolean
  min?: number
  max?: number
  placeholder?: string
  help?: string
  /** span both columns */
  full?: boolean
  showIf?: (values: Values) => boolean
  section?: string
}

const optionsOf = (f: Field, values: Values): Option[] => {
  const o = typeof f.options === 'function' ? f.options(values) : f.options ?? []
  return o.map((x) => (typeof x === 'string' ? { value: x, label: x } : x))
}

export function toFormValues(fields: Field[], initial: Values = {}): Values {
  return Object.fromEntries(fields.map((f) => {
    const v = initial[f.name]
    if (f.type === 'checkbox') return [f.name, !!v]
    if (f.type === 'multiselect' || f.type === 'files' || f.type === 'media') return [f.name, Array.isArray(v) ? v : []]
    if (f.type === 'lines') return [f.name, Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : (x as { text: string }).text)).join('\n') : (v ?? '')]
    return [f.name, v === undefined || v === null ? '' : String(v)]
  }))
}

/** Converts raw form strings back to typed values. */
export function fromFormValues(fields: Field[], values: Values, initial: Values = {}): Values {
  return Object.fromEntries(fields.map((f) => {
    const v = values[f.name]
    if (f.type === 'number' || f.type === 'money') return [f.name, v === '' || v === undefined ? 0 : Math.round(Number(v) * 100) / 100]
    if (f.type === 'lines') {
      const old = (initial[f.name] as { text: string; done: boolean }[] | undefined) ?? []
      return [f.name, String(v ?? '').split('\n').map((s) => s.trim()).filter(Boolean).map((text) => ({ text, done: old.find((o) => o.text === text)?.done ?? false }))]
    }
    return [f.name, typeof v === 'string' ? v.trim() : v]
  }))
}

export function buildSchema(fields: Field[]) {
  return z.record(z.string(), z.unknown()).superRefine((values, ctx) => {
    for (const f of fields) {
      if (f.showIf && !f.showIf(values)) continue
      const v = values[f.name]
      const fail = (message: string) => ctx.addIssue({ code: 'custom', path: [f.name], message })
      const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0) || (typeof v === 'string' && !v.trim())
      if (empty) {
        if (f.required) fail('This field is required')
        continue
      }
      if (f.type === 'number' || f.type === 'money') {
        const n = Number(v)
        if (!Number.isFinite(n)) fail('Enter a valid number')
        else if (n < (f.min ?? 0)) fail(`Must be at least ${f.min ?? 0}`)
        else if (f.max !== undefined && n > f.max) fail(`Must be at most ${f.max}`)
      }
      if (f.type === 'email' && !z.string().email().safeParse(String(v).trim()).success) fail('Enter a valid email address')
      if (f.type === 'tel' && !/^\+?[0-9\s-]{10,15}$/.test(String(v).trim())) fail('Enter a valid phone number')
      if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(String(v))) fail('Enter a valid date')
    }
  })
}

export function SchemaForm({ id, fields, initial, onSubmit, onDirty, onValues }: { id: string; fields: Field[]; initial?: Values; onSubmit: (values: Values) => void; onDirty?: (dirty: boolean) => void; onValues?: (values: Values) => void }) {
  const t = useT()
  const schema = useMemo(() => buildSchema(fields), [fields])
  const { control, register, handleSubmit, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toFormValues(fields, initial) })
  const values = useWatch({ control }) as Values
  useEffect(() => { onValues?.(values) }, [values, onValues])
  return (
    <form id={id} noValidate onChange={() => onDirty?.(true)} onSubmit={handleSubmit((v) => onSubmit(fromFormValues(fields, v, initial)))} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      {fields.map((f, i) => {
        if (f.showIf && !f.showIf(values)) return null
        const error = errors[f.name]?.message as string | undefined
        const fieldId = `${id}-${f.name}`
        const type = f.type ?? 'text'
        const full = f.full || ['textarea', 'multiselect', 'files', 'media', 'image', 'lines'].includes(type)
        const header = f.section && f.section !== fields[i - 1]?.section ? <h3 key={`${f.name}-h`} className="mt-1 text-sm font-bold text-brand-text sm:col-span-2">{t(f.section)}</h3> : null
        const aria = { id: fieldId, 'aria-invalid': !!error }
        const node = type === 'checkbox' ? (
          <label key={f.name} className={cn('flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium', full && 'sm:col-span-2')}>
            <input type="checkbox" className="size-5 accent-[#c2410c]" {...register(f.name)} /> {t(f.label)}
          </label>
        ) : (
          <FormField key={f.name} label={f.label} required={f.required} error={error} help={f.help} htmlFor={fieldId} className={full ? 'sm:col-span-2' : undefined}>
            {type === 'textarea' || type === 'lines' ? (
              <textarea {...aria} rows={type === 'lines' ? 4 : 3} className="field" placeholder={f.placeholder ? t(f.placeholder) : undefined} {...register(f.name)} />
            ) : type === 'select' ? (
              <Controller control={control} name={f.name} render={({ field }) => {
                const options = optionsOf(f, values)
                return options.length > 7 ? (
                  <Combobox id={fieldId} label={t(f.label)} invalid={!!error} value={String(field.value ?? '')} options={options} onChange={(v) => { field.onChange(v); onDirty?.(true) }} />
                ) : (
                  <select {...aria} className="field" value={String(field.value ?? '')} onChange={(e) => field.onChange(e.target.value)} onBlur={field.onBlur}>
                    <option value="">{t('Select')}</option>
                    {options.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
                  </select>
                )
              }} />
            ) : type === 'multiselect' ? (
              <Controller control={control} name={f.name} render={({ field }) => <CheckList options={optionsOf(f, values)} value={(field.value as string[]) ?? []} onChange={(v) => { field.onChange(v); onDirty?.(true) }} />} />
            ) : type === 'files' || type === 'media' ? (
              <Controller control={control} name={f.name} render={({ field }) => <FileUploader accept={type === 'media' ? 'media' : 'any'} value={(field.value as FileRef[]) ?? []} onChange={(v) => { field.onChange(v); onDirty?.(true) }} />} />
            ) : type === 'image' ? (
              <Controller control={control} name={f.name} render={({ field }) => <ImageUploader value={String(field.value ?? '')} onChange={(v) => { field.onChange(v); onDirty?.(true) }} />} />
            ) : (
              <input {...aria} className="field" placeholder={f.placeholder ? t(f.placeholder) : undefined}
                type={type === 'money' || type === 'number' ? 'number' : type}
                inputMode={type === 'money' || type === 'number' ? 'decimal' : type === 'tel' ? 'tel' : undefined}
                step={type === 'money' || type === 'number' ? 'any' : undefined}
                {...register(f.name)} />
            )}
          </FormField>
        )
        return header ? [header, node] : node
      })}
    </form>
  )
}
export { toOptions }

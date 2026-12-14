import { useId, useState, type ReactNode } from 'react'
import { Check, ChevronDown, FileText, Paperclip, Search, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import type { FileRef } from '@/types'
import { cn, fileSize } from '@/utils/format'
import { useT } from '@/i18n'
import { saveFile, validateFile, downloadFile } from '@/services/storage/files'
import { Button, IconButton, Media } from './index'

export interface Option { value: string; label: string }
export const toOptions = (list: readonly string[]): Option[] => list.map((v) => ({ value: v, label: v }))

export function FormField({ label, error, help, required, children, htmlFor, className }: { label: string; error?: string; help?: string; required?: boolean; children: ReactNode; htmlFor?: string; className?: string }) {
  const t = useT()
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={htmlFor} className="mb-1 block text-[13px] font-semibold">
        {t(label)}
        {required && <span className="text-danger" aria-hidden> *</span>}
      </label>
      {children}
      {help && !error && <p className="mt-1 text-xs text-muted">{t(help)}</p>}
      {error && <p role="alert" className="mt-1 text-xs font-medium text-danger">{t(error)}</p>}
    </div>
  )
}

/** Searchable dropdown that expands in place, so it works inside sheets on small screens. */
export function Combobox({ id, value, options, onChange, placeholder = 'Select', invalid, label }: { id?: string; value: string; options: Option[]; onChange: (v: string) => void; placeholder?: string; invalid?: boolean; label?: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const listId = useId()
  const selected = options.find((o) => o.value === value)
  const filtered = options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()))
  const choose = (v: string) => {
    onChange(v)
    setOpen(false)
    setQ('')
  }
  return (
    <div onKeyDown={(e) => {
      if (!open) return
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) }
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(filtered.length - 1, a + 1)) }
      if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
      if (e.key === 'Enter' && filtered[active]) { e.preventDefault(); choose(filtered[active].value) }
    }}>
      <button id={id} type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={label} aria-invalid={invalid} onClick={() => { setOpen(!open); setActive(0) }}
        className="field flex items-center justify-between gap-2 text-left">
        <span className={cn('truncate', !selected && 'text-muted')}>{selected ? t(selected.label) : t(placeholder)}</span>
        <ChevronDown size={16} className="shrink-0 text-muted" />
      </button>
      {open && (
        <div className="mt-1 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
          <div className="flex items-center gap-2 border-b border-line px-3">
            <Search size={15} className="text-muted" />
            <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setActive(0) }} placeholder={t('Search')} aria-label={t('Search')} aria-controls={listId}
              className="min-h-11 w-full bg-transparent text-base outline-none md:text-sm" />
          </div>
          <ul id={listId} role="listbox" className="max-h-56 overflow-y-auto">
            {filtered.length === 0 && <li className="px-3 py-3 text-sm text-muted">{t('No records found')}</li>}
            {filtered.map((o, i) => (
              <li key={o.value} role="option" aria-selected={o.value === value}>
                <button type="button" onClick={() => choose(o.value)} className={cn('flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-surface2', i === active && 'bg-surface2')}>
                  <span className="min-w-0 break-words">{t(o.label)}</span>
                  {o.value === value && <Check size={15} className="shrink-0 text-success" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export function CheckList({ options, value, onChange }: { options: Option[]; value: string[]; onChange: (v: string[]) => void }) {
  const t = useT()
  const [q, setQ] = useState('')
  const shown = options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="rounded-xl border border-line">
      {options.length > 8 && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search')} aria-label={t('Search')} className="min-h-11 w-full border-b border-line bg-transparent px-3 text-base outline-none md:text-sm" />}
      <div className="max-h-52 overflow-y-auto">
        {shown.map((o) => (
          <label key={o.value} className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 text-sm hover:bg-surface2">
            <input type="checkbox" className="size-4 accent-[#c2410c]" checked={value.includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((x) => x !== o.value))} />
            <span className="min-w-0 break-words">{o.label}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

export function FileUploader({ value, onChange, accept = 'any', label = 'Upload', capture, single }: { value: FileRef[]; onChange: (v: FileRef[]) => void; accept?: 'image' | 'media' | 'any'; label?: string; capture?: 'environment' | 'user'; single?: boolean }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const inputId = useId()
  const add = async (list: FileList | null) => {
    if (!list?.length) return
    setBusy(true)
    const saved: FileRef[] = []
    for (const file of Array.from(list)) {
      const error = validateFile(file, accept)
      if (error) { toast.error(error); continue }
      try {
        saved.push(await saveFile(file))
      } catch (e) {
        console.error(e)
        toast.error(`${file.name}: could not be stored. Browser storage may be full or blocked.`)
      }
    }
    setBusy(false)
    if (saved.length) onChange(single ? saved.slice(0, 1) : [...value, ...saved])
  }
  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className={cn('flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line px-3 text-sm font-semibold text-muted hover:border-accent hover:text-ink has-focus-visible:outline-2 has-focus-visible:outline-accent', busy && 'opacity-60')}>
        <Upload size={16} /> {busy ? '…' : t(label)}
        <input id={inputId} type="file" className="sr-only" multiple={!single} capture={capture} disabled={busy}
          accept={accept === 'image' ? 'image/png,image/jpeg,image/webp,image/gif' : accept === 'media' ? 'image/png,image/jpeg,image/webp,video/mp4,video/webm' : 'image/*,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx'}
          onChange={(e) => { void add(e.target.files); e.target.value = '' }} />
      </label>
      {value.length > 0 && <FileList files={value} onRemove={(id) => onChange(value.filter((f) => f.id !== id))} />}
    </div>
  )
}

export function FileList({ files, onRemove }: { files: FileRef[] | undefined; onRemove?: (id: string) => void }) {
  if (!files?.length) return null
  return (
    <ul className="space-y-1.5">
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-2 rounded-xl border border-line p-1.5">
          {f.mime.startsWith('image/') ? <Media src={`file:${f.id}`} alt={f.name} className="size-11 rounded-lg object-cover" />
            : <span className="flex size-11 items-center justify-center rounded-lg bg-surface2">{f.mime.startsWith('video') ? <Paperclip size={18} /> : <FileText size={18} />}</span>}
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => downloadFile(f).catch((e: Error) => toast.error(e.message))}>
            <span className="block truncate text-sm font-medium">{f.name}</span>
            <span className="text-xs text-muted">{fileSize(f.size)}</span>
          </button>
          {onRemove && <IconButton label="Remove file" onClick={() => onRemove(f.id)}><Trash2 size={16} /></IconButton>}
        </li>
      ))}
    </ul>
  )
}

export function ImageUploader({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-2">
      {value && <Media src={value} alt="Selected photograph" className="h-36 w-full rounded-xl object-cover" />}
      <FileUploader single accept="image" label={value ? 'Change photograph' : 'Upload photograph'} value={[]} onChange={(f) => onChange(`file:${f[0].id}`)} />
      {value.startsWith('file:') && <Button size="sm" variant="ghost" onClick={() => onChange('')}>Remove photograph</Button>}
    </div>
  )
}

import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react'
import type { LineItem } from '@/types'
import { Badge, Button, EmptyState, IconButton } from '@/components/ui'
import { askConfirm, openForm } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { inr, num, uid } from '@/utils/format'

/** Mobile-friendly line items: cards rather than a wide table. */
export function LineEditor({ items, onChange, sections }: { items: LineItem[]; onChange: (items: LineItem[]) => void; sections: string[] }) {
  const t = useT()
  const edit = (item?: LineItem) =>
    openForm({
      title: item ? 'Edit item' : 'Add item',
      fields: [
        { name: 'section', label: 'Type', type: 'select', options: sections, required: true },
        { name: 'unit', label: 'Unit', type: 'select', options: ['Sqft', 'Sqm', 'Cum', 'Cft', 'Rft', 'Nos', 'Kg', 'Bags', 'Days', 'Lumpsum'], required: true },
        { name: 'description', label: 'Description', required: true, full: true },
        { name: 'qty', label: 'Quantity', type: 'number', required: true },
        { name: 'rate', label: 'Rate (₹)', type: 'money', required: true },
      ],
      initial: (item as unknown as Record<string, unknown>) ?? { section: sections[0], unit: 'Nos' },
      onSubmit: (v) => {
        const next = { ...(v as unknown as LineItem), id: item?.id ?? uid('li') }
        onChange(item ? items.map((x) => (x.id === item.id ? next : x)) : [...items, next])
      },
    })
  const move = (i: number, d: number) => {
    const copy = [...items]
    ;[copy[i], copy[i + d]] = [copy[i + d], copy[i]]
    onChange(copy)
  }
  return (
    <div>
      {items.length === 0 ? <EmptyState title="Nothing here yet" /> : (
        <ol className="space-y-2">
          {items.map((x, i) => (
            <li key={x.id} className="rounded-xl border border-line p-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold break-words">{i + 1}. {x.description}</p>
                  <p className="num text-xs text-muted">{num(x.qty)} {x.unit} × {inr(x.rate)}</p>
                </div>
                <span className="num shrink-0 text-sm font-bold">{inr(x.qty * x.rate)}</span>
              </div>
              <div className="mt-1 flex items-center">
                <Badge>{t(x.section)}</Badge>
                <span className="ml-auto" />
                <IconButton label="Move up" disabled={i === 0} className="disabled:opacity-30" onClick={() => move(i, -1)}><ArrowUp size={15} /></IconButton>
                <IconButton label="Move down" disabled={i === items.length - 1} className="disabled:opacity-30" onClick={() => move(i, 1)}><ArrowDown size={15} /></IconButton>
                <IconButton label="Edit item" onClick={() => edit(x)}><Pencil size={15} /></IconButton>
                <IconButton label="Delete item" onClick={() => askConfirm({ title: 'Delete this item?', body: x.description, danger: true, confirmLabel: 'Delete', onConfirm: () => onChange(items.filter((y) => y.id !== x.id)) })}><Trash2 size={15} /></IconButton>
              </div>
            </li>
          ))}
        </ol>
      )}
      <Button className="mt-2 w-full" onClick={() => edit()}><Plus size={16} />{t('Add item')}</Button>
    </div>
  )
}

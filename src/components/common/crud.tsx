import { Archive, Pencil, RotateCcw } from 'lucide-react'
import type { CollectionName, Collections } from '@/types'
import { useDb } from '@/store/db'
import { currentUser, partyOf } from '@/store/session'
import { askConfirm, openForm } from '@/components/ui/dialogs'
import type { Field, Values } from '@/components/ui/SchemaForm'
import type { Action } from './ResourcePage'

interface Options {
  title: string
  fields: Field[]
  initial?: Values
  /** Extra values merged into the record. */
  extra?: (values: Values) => Values
  validate?: (values: Values, id?: string) => string | null
  after?: (id: string) => void
}

export function addRecord<K extends CollectionName>(name: K, o: Options) {
  openForm({
    title: o.title,
    fields: o.fields,
    initial: o.initial,
    onSubmit: (values) => {
      const error = o.validate?.(values)
      if (error) return error
      const u = currentUser()
      const record = useDb.getState().add(name, { ...values, ...o.extra?.(values) } as never, u ? partyOf(u) : undefined)
      o.after?.(record.id)
      return null
    },
  })
}

export function editAction<K extends CollectionName>(name: K, o: Options & { show?: (r: Collections[K]) => boolean }): Action<Collections[K]> {
  return {
    label: 'Edit',
    icon: <Pencil size={16} />,
    show: o.show,
    onClick: (row) =>
      openForm({
        title: o.title,
        fields: o.fields,
        initial: row as unknown as Values,
        onSubmit: (values) => {
          const error = o.validate?.(values, row.id)
          if (error) return error
          useDb.getState().update(name, row.id, { ...values, ...o.extra?.(values) } as never)
          o.after?.(row.id)
          return null
        },
      }),
  }
}

/** Archive keeps history intact; records linked to money are never hard deleted. */
export function archiveActions<K extends CollectionName>(name: K, guard?: (r: Collections[K]) => string | null): Action<Collections[K]>[] {
  return [
    {
      label: 'Archive',
      icon: <Archive size={16} />,
      variant: 'ghost',
      show: (r) => !r.archived,
      onClick: (row) =>
        askConfirm({
          title: 'Archive this record?',
          body: 'It will be hidden from active lists. You can restore it later.',
          confirmLabel: 'Archive',
          danger: true,
          success: 'Archived',
          onConfirm: () => {
            const blocked = guard?.(row)
            if (blocked) return blocked
            useDb.getState().update(name, row.id, { archived: true } as never)
          },
        }),
    },
    {
      label: 'Restore',
      icon: <RotateCcw size={16} />,
      show: (r) => !!r.archived,
      onClick: (row) => useDb.getState().update(name, row.id, { archived: false } as never),
    },
  ]
}

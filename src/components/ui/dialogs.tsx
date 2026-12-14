import { useRef, useState } from 'react'
import { create } from 'zustand'
import { toast } from 'sonner'
import { tNow, useT } from '@/i18n'
import { Button } from './index'
import { Modal, type ModalVariant } from './Modal'
import { SchemaForm, type Field, type Values } from './SchemaForm'

export interface FormConfig {
  title: string
  description?: string
  fields: Field[]
  initial?: Values
  submitLabel?: string
  wide?: boolean
  variant?: ModalVariant
  /** Return an error message to keep the form open; return nothing on success. */
  onSubmit: (values: Values) => string | null | void | Promise<string | null | void>
  success?: string
}
interface ConfirmConfig {
  title: string
  body: string
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => void | string | null | Promise<void | string | null>
  success?: string
}

interface DialogState {
  form: (FormConfig & { key: number }) | null
  confirm: ConfirmConfig | null
}
const useDialogs = create<DialogState>()(() => ({ form: null, confirm: null }))
let key = 0
export const openForm = (config: FormConfig) => useDialogs.setState({ form: { ...config, key: ++key } })
export const askConfirm = (config: ConfirmConfig) => useDialogs.setState({ confirm: config })

/** Runs an action and reports success only when it really succeeded. */
export async function run(action: () => unknown, success?: string): Promise<boolean> {
  try {
    const result = await action()
    if (typeof result === 'string') {
      toast.error(tNow(result))
      return false
    }
    if (success) toast.success(tNow(success))
    return true
  } catch (error) {
    console.error(error)
    toast.error(error instanceof Error ? error.message : 'Something went wrong')
    return false
  }
}

function FormDialog({ config }: { config: FormConfig & { key: number } }) {
  const t = useT()
  const dirty = useRef(false)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const close = () => useDialogs.setState({ form: null })
  const requestClose = () => {
    if (!dirty.current) return close()
    askConfirm({ title: 'Discard changes?', body: 'The information you entered has not been saved.', confirmLabel: 'Discard', danger: true, onConfirm: close })
  }
  const submit = async (values: Values) => {
    if (busyRef.current) return // blocks double submission
    busyRef.current = true
    setBusy(true)
    const ok = await run(() => config.onSubmit(values), config.success ?? 'Saved')
    busyRef.current = false
    setBusy(false)
    if (ok && useDialogs.getState().form?.key === config.key) close()
  }
  const formId = `form-${config.key}`
  return (
    <Modal open onClose={requestClose} title={config.title} description={config.description} variant={config.variant ?? (config.fields.length > 6 ? 'full' : 'sheet')} wide={config.wide}
      footer={<>
        <Button onClick={requestClose}>{t('Cancel')}</Button>
        <Button variant="primary" type="submit" form={formId} loading={busy}>{t(config.submitLabel ?? 'Save')}</Button>
      </>}>
      <SchemaForm id={formId} fields={config.fields} initial={config.initial} onSubmit={submit} onDirty={(d) => (dirty.current = d)} />
    </Modal>
  )
}

export function DialogHost() {
  const t = useT()
  const form = useDialogs((s) => s.form)
  const confirm = useDialogs((s) => s.confirm)
  const close = () => useDialogs.setState({ confirm: null })
  return (
    <>
      {form && <FormDialog key={form.key} config={form} />}
      {confirm && (
        <Modal open onClose={close} title={confirm.title}
          footer={<>
            <Button onClick={close}>{t('Cancel')}</Button>
            <Button variant={confirm.danger ? 'danger' : 'primary'} onClick={async () => { close(); await run(confirm.onConfirm, confirm.success) }}>{t(confirm.confirmLabel ?? 'Confirm')}</Button>
          </>}>
          <p className="text-sm text-muted">{t(confirm.body)}</p>
        </Modal>
      )}
    </>
  )
}

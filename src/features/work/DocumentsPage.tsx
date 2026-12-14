import { useEffect, useState } from 'react'
import { Download, Eye, FileText, History, Pencil, Upload } from 'lucide-react'
import { toast } from 'sonner'
import type { Doc } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { archiveActions, editAction } from '@/components/common/crud'
import { Button, ErrorState, useFileUrl } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { openForm, run } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { downloadBlob, downloadFile, getFile } from '@/services/storage/files'
import { hasPermission } from '@/services/permissions'
import { DOC_FOLDERS } from '@/data/constants'
import { daysFromToday, fileSize, fmtDate, fmtDateTime, today } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { addDocument, projectOptions } from '../forms'

async function downloadDoc(d: Doc) {
  if (d.file) return downloadFile(d.file)
  downloadBlob(new Blob([d.content ?? ''], { type: 'text/plain;charset=utf-8' }), d.name)
}

function Preview({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const t = useT()
  const url = useFileUrl(doc.file?.id)
  const [text, setText] = useState(doc.content ?? '')
  useEffect(() => {
    if (doc.file?.mime.startsWith('text/')) void getFile(doc.file.id).then(async (f) => f && setText(await f.blob.text()))
  }, [doc])
  const mime = doc.file?.mime ?? 'text/plain'
  return (
    <Modal open onClose={onClose} title={doc.name} variant="full" wide footer={<Button variant="primary" onClick={() => void run(() => downloadDoc(doc))}><Download size={16} />{t('Download')}</Button>}>
      {url.failed ? <ErrorState title="File unavailable" message="This file is no longer stored on this device." />
        : mime.startsWith('image/') ? <img src={url.url} alt={doc.name} className="mx-auto max-h-[70dvh] max-w-full" />
        : mime === 'application/pdf' ? (
          <div className="space-y-2">
            <iframe src={url.url} title={doc.name} className="h-[65dvh] w-full rounded-xl border border-line" />
            {url.url && <a className="text-sm font-semibold text-info" href={url.url} target="_blank" rel="noreferrer">{t('Open in a new tab')}</a>}
          </div>
        ) : mime.startsWith('text/') ? <pre className="rounded-xl bg-surface2 p-4 text-sm whitespace-pre-wrap">{text}</pre>
        : <p className="text-sm text-muted">{t('This file type cannot be previewed. Download it to open it.')}</p>}
    </Modal>
  )
}

export default function DocumentsPage({ projectId, customerId, employeeId, supplierId }: PageProps & { customerId?: string; employeeId?: string; supplierId?: string }) {
  const t = useT()
  const { db, user, eng, ids, projectName } = useScope(projectId)
  const [preview, setPreview] = useState<Doc | null>(null)
  const embedded = !!(projectId || customerId || employeeId || supplierId)
  const rows = db.documents.filter((d) => {
    if (projectId) return d.projectId === projectId && (eng || (user.role === 'customer' ? d.customerVisible : d.employeeVisible))
    if (customerId) return d.customerId === customerId || db.projects.some((p) => p.id === d.projectId && p.customerId === customerId)
    if (employeeId) return d.employeeId === employeeId
    if (supplierId) return d.supplierId === supplierId
    if (eng) return true
    if (user.role === 'customer') return d.customerVisible && (d.customerId === user.customerId || (!!d.projectId && ids.has(d.projectId)))
    return hasPermission(db, user, 'view_drawings') && d.employeeVisible && !!d.projectId && ids.has(d.projectId)
  })
  const expiry = (d: Doc) => (!d.expiryDate ? 'No expiry' : d.expiryDate < today() ? 'Expired' : d.expiryDate <= daysFromToday(30) ? 'Expiring soon' : 'Valid')

  const newVersion = (d: Doc) =>
    openForm({
      title: 'Upload new version',
      fields: [{ name: 'files', label: 'File', type: 'files', required: true }],
      onSubmit: (v) => {
        const file = (v.files as NonNullable<Doc['file']>[])[0]
        useDb.getState().update('documents', d.id, { file, content: undefined, versions: d.file ? [...d.versions, { file: d.file, at: d.updatedAt }] : d.versions })
      },
    })

  return (
    <>
      <ResourcePage<Doc>
        embedded={embedded}
        title={eng ? 'Documents' : user.role === 'customer' ? 'Documents' : 'Authorised Drawings'}
        rows={rows}
        name={(d) => d.name}
        sub={(d) => `${d.folder}${d.projectId ? ` · ${projectName(d.projectId)}` : ''}`}
        lead={() => <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-surface2"><FileText size={20} /></span>}
        tabs={DOC_FOLDERS.filter((f) => rows.some((d) => d.folder === f))}
        tabOf={(d) => d.folder}
        columns={[
          { label: 'Folder', value: (d) => d.folder },
          { label: 'Updated', value: (d) => d.updatedAt.slice(0, 10), kind: 'date' },
          { label: 'Expiry', value: (d) => (d.expiryDate ? `${fmtDate(d.expiryDate)} · ${expiry(d)}` : '—') },
          { label: 'Size', value: (d) => (d.file ? fileSize(d.file.size) : 'Text') },
          ...(eng ? [{ label: 'Customer access', value: (d: Doc) => (d.customerVisible ? 'Shared' : 'Private') }] : []),
        ]}
        filters={[...(projectId ? [] : [{ label: 'Building', get: (d: Doc) => (d.projectId ? projectName(d.projectId) : 'General') }]), { label: 'Expiry', get: expiry }]}
        add={eng ? { label: 'Upload', onClick: () => addDocument(projectId ? { projectId } : customerId ? { customerId } : employeeId ? { employeeId } : supplierId ? { supplierId } : {}) } : undefined}
        actions={[
          { label: 'Preview', icon: <Eye size={15} />, variant: 'primary', onClick: setPreview },
          { label: 'Download', icon: <Download size={15} />, onClick: (d) => void downloadDoc(d).catch((e: Error) => toast.error(e.message)) },
          ...(eng ? [
            { ...editAction('documents', { title: 'Rename and permissions', fields: [{ name: 'name', label: 'Name', required: true, full: true }, { name: 'folder', label: 'Folder', type: 'select', options: DOC_FOLDERS, required: true }, { name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions() }, { name: 'expiryDate', label: 'Expiry date', type: 'date' }, { name: 'customerVisible', label: 'Visible to the customer', type: 'checkbox' }, { name: 'employeeVisible', label: 'Visible to site employees', type: 'checkbox' }] }), label: 'Rename / permissions', icon: <Pencil size={15} /> },
            { label: 'New version', icon: <Upload size={15} />, onClick: newVersion },
            ...archiveActions('documents'),
          ] : []),
        ]}
        detail={(d) => d.versions.length > 0 && (
          <div>
            <h3 className="mb-1 flex items-center gap-1.5 text-sm font-bold"><History size={15} />{t('Version history')}</h3>
            {[...d.versions].reverse().map((v) => (
              <button key={v.file.id} type="button" className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-sm" onClick={() => void run(() => downloadFile(v.file))}>
                <span className="min-w-0 truncate">{v.file.name}</span><span className="shrink-0 text-xs text-muted">{fmtDateTime(v.at)}</span>
              </button>
            ))}
          </div>
        )}
      />
      {preview && <Preview doc={preview} onClose={() => setPreview(null)} />}
    </>
  )
}

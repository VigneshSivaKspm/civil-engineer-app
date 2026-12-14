import { useState } from 'react'
import { Download, FileSpreadsheet, FileText, Printer, Share2, Table } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { run } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { downloadCsv, downloadPdf, downloadXlsx, printDocument, shareDocument, type DocumentSpec } from '@/services/reports/export'

export function ExportMenu({ build, label = 'Export', variant }: { build: () => DocumentSpec; label?: string; variant?: 'primary' | 'outline' }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const items = [
    { id: 'pdf', label: 'PDF', icon: FileText, go: async () => { if ((await downloadPdf(build())) === 'print') toast.info(t('Tamil text is prepared with the print layout. Choose "Save as PDF" in the print window.')) } },
    { id: 'xlsx', label: 'Excel (XLSX)', icon: FileSpreadsheet, go: () => downloadXlsx(build()) },
    { id: 'csv', label: 'CSV', icon: Table, go: async () => downloadCsv(build()) },
    { id: 'print', label: 'Print', icon: Printer, go: async () => printDocument(build()) },
    { id: 'share', label: 'Share', icon: Share2, go: () => shareDocument(build()) },
  ]
  return (
    <>
      <Button variant={variant ?? 'outline'} onClick={() => setOpen(true)} aria-label={t(label)}>
        <Download size={17} /> <span className="max-sm:sr-only">{t(label)}</span>
      </Button>
      {open && (
        <Modal open onClose={() => setOpen(false)} title={label} variant="sheet">
          <div className="grid gap-2">
            {items.map((i) => (
              <Button key={i.id} className="justify-start" onClick={async () => { setOpen(false); await run(i.go) }}>
                <i.icon size={18} /> {t(i.label)}
              </Button>
            ))}
          </div>
        </Modal>
      )}
    </>
  )
}

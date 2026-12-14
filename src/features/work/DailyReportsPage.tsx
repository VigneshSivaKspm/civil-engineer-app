import { useState } from 'react'
import { Check, Eye, FileDown, Pencil, Send, Undo2, Upload } from 'lucide-react'
import type { DailyReport } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { openForm, run } from '@/components/ui/dialogs'
import { Modal } from '@/components/ui/Modal'
import { Media, StatusBadge } from '@/components/ui'
import { publishReport, reviewReport, saveReport } from '@/store/actions'
import { downloadPdf } from '@/services/reports/export'
import { fmtDate } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { reportForm } from '../forms'
import { ReportView, reportSpec } from './ReportView'

export default function DailyReportsPage({ projectId }: PageProps) {
  const { db, user, eng, inScope, projectName, employeeName } = useScope(projectId)
  const [preview, setPreview] = useState<DailyReport | null>(null)
  const rows = db.dailyReports
    .filter((r) => inScope(r) && (eng || r.authorId === user.employeeId) && (!eng || r.status !== 'Draft'))
    .sort((a, b) => b.date.localeCompare(a.date))
  const mine = (r: DailyReport) => r.authorId === user.employeeId

  const review = (r: DailyReport, approve: boolean) =>
    openForm({
      title: approve ? 'Approve report' : 'Return for correction',
      fields: [{ name: 'remarks', label: 'Engineer remarks', type: 'textarea', required: !approve }],
      submitLabel: approve ? 'Approve' : 'Return',
      onSubmit: (v) => { reviewReport(r.id, approve, String(v.remarks)) },
    })
  const publish = (r: DailyReport) =>
    openForm({
      title: 'Publish to customer',
      description: 'The customer will see this report and its photographs immediately.',
      fields: [{ name: 'hide', label: 'Hide expenses, problems and internal remarks from the customer', type: 'checkbox' }],
      initial: { hide: true },
      submitLabel: 'Publish',
      success: 'Published to the customer',
      onSubmit: (v) => publishReport(r.id, !!v.hide),
    })

  return (
    <>
      <ResourcePage<DailyReport>
        embedded={!!projectId}
        title={eng ? 'Daily Reports' : 'Work Updates'}
        rows={rows}
        name={(r) => `${fmtDate(r.date)} · ${projectName(r.projectId)}`}
        sub={(r) => r.workDone}
        status={(r) => r.status}
        tabs={eng ? ['Submitted', 'Approved', 'Published', 'Returned'] : ['Draft', 'Submitted', 'Returned', 'Approved', 'Published']}
        lead={(r) => (r.photos[0] ? <Media src={`file:${r.photos[0].id}`} alt="" className="size-11 shrink-0 rounded-lg object-cover" /> : undefined)}
        columns={[
          { label: 'By', value: (r) => employeeName(r.authorId) },
          { label: 'Workers', value: (r) => r.workers, kind: 'number' },
          { label: 'Weather', value: (r) => r.weather },
          { label: 'Status', value: (r) => r.status, kind: 'status' },
        ]}
        filters={projectId ? [] : [{ label: 'Building', get: (r) => projectName(r.projectId) }]}
        dateOf={(r) => r.date}
        add={{ label: 'Daily Update', onClick: () => reportForm(projectId) }}
        actions={[
          { label: 'Edit', icon: <Pencil size={15} />, show: (r) => ['Draft', 'Returned'].includes(r.status) && (eng || mine(r)), onClick: (r) => reportForm(r.projectId, r.id) },
          { label: 'Submit', icon: <Upload size={15} />, variant: 'primary', show: (r) => ['Draft', 'Returned'].includes(r.status) && (eng || mine(r)), onClick: (r) => void run(() => { const { id, createdAt: _c, updatedAt: _u, createdBy: _b, companyId: _co, ...data } = r; saveReport({ ...data, status: 'Submitted' }, id) }, 'Submitted to the engineer') },
          { label: 'Approve', icon: <Check size={15} />, variant: 'success', show: (r) => eng && r.status === 'Submitted', onClick: (r) => review(r, true) },
          { label: 'Return for correction', icon: <Undo2 size={15} />, show: (r) => eng && r.status === 'Submitted', onClick: (r) => review(r, false) },
          { label: 'Publish to customer', icon: <Send size={15} />, variant: 'primary', show: (r) => eng && r.status === 'Approved', onClick: publish },
          { label: 'Customer preview', icon: <Eye size={15} />, show: () => eng, onClick: setPreview },
          { label: 'Download PDF', icon: <FileDown size={15} />, onClick: (r) => void run(() => downloadPdf(reportSpec(db, r, false))) },
        ]}
        detail={(r) => <><StatusBadge status={r.status} /><ReportView db={db} report={r} forCustomer={false} /></>}
        emptyHint="Daily updates keep the engineer and the building owner informed."
      />
      {preview && (
        <Modal open onClose={() => setPreview(null)} title="Customer preview">
          <ReportView db={db} report={{ ...preview, hideInternal: preview.status === 'Published' ? preview.hideInternal : true }} forCustomer />
        </Modal>
      )}
    </>
  )
}

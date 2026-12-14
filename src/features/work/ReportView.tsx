import type { DailyReport, DB } from '@/types'
import { KeyValues, Media } from '@/components/ui'
import { useT } from '@/i18n'
import { fmtDate, inr } from '@/utils/format'
import type { DocumentSpec } from '@/services/reports/export'

/** Fields of a daily report. Customer copies never include cost, problems or internal remarks when hidden. */
export function reportRows(db: DB, r: DailyReport, forCustomer: boolean): [string, string][] {
  const internal = !forCustomer || !r.hideInternal
  const rows: [string, string | undefined][] = [
    ['Building', db.projects.find((p) => p.id === r.projectId)?.name],
    ['Report date', fmtDate(r.date)],
    ['Weather', r.weather],
    ['Construction stage', db.stages.find((s) => s.id === r.stageId)?.title],
    ['Work completed', r.workDone],
    ['Ongoing work', r.ongoing],
    ['Pending work', r.pending],
    ["Tomorrow's plan", r.tomorrow],
    ['Workers present', String(r.workers)],
    ['Materials received', r.materialsReceived],
    ['Materials consumed', r.materialsConsumed],
    ['Equipment used', r.equipment],
    ['Expenses today', internal ? inr(r.expenses) : ''],
    ['Problems', internal ? r.problems : ''],
    ['Delay reasons', internal ? r.delayReasons : ''],
    ['Required materials', internal ? r.requiredMaterials : ''],
    ['Supervisor remarks', internal ? r.supervisorRemarks : ''],
    ['Engineer remarks', internal ? r.engineerRemarks : ''],
  ]
  return rows.filter((x): x is [string, string] => !!x[1])
}

export function reportSpec(db: DB, r: DailyReport, forCustomer: boolean): DocumentSpec {
  const name = db.projects.find((p) => p.id === r.projectId)?.name ?? ''
  return { title: 'Daily Progress Report', filename: `daily-report-${name}-${r.date}`, meta: reportRows(db, r, forCustomer), tables: [], signature: true }
}

export function ReportView({ db, report, forCustomer }: { db: DB; report: DailyReport; forCustomer: boolean }) {
  const t = useT()
  return (
    <div className="space-y-3">
      <KeyValues cols={1} items={reportRows(db, report, forCustomer)} />
      {report.photos.length > 0 && (
        <div>
          <h3 className="mb-1.5 text-sm font-bold">{t('Photographs')}</h3>
          <div className="grid grid-cols-3 gap-2">
            {report.photos.map((f) => <Media key={f.id} src={`file:${f.id}`} video={f.mime.startsWith('video')} alt={f.name} className="aspect-square w-full rounded-xl object-cover" />)}
          </div>
        </div>
      )}
    </div>
  )
}

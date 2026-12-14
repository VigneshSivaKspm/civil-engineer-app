import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, CheckCheck, ChevronLeft, ChevronRight, Pencil, Search } from 'lucide-react'
import type { Attendance, AttendanceStatus, Employee } from '@/types'
import { Avatar, Button, Card, EmptyState, IconButton, PageHeader, StatCard, StatusBadge, Tabs } from '@/components/ui'
import { ExportMenu } from '@/components/common/ExportMenu'
import { askConfirm, openForm, run } from '@/components/ui/dialogs'
import type { Values } from '@/components/ui/SchemaForm'
import { useT } from '@/i18n'
import { approveAttendance, markAttendance } from '@/store/actions'
import { hasPermission } from '@/services/permissions'
import { payableDays, approvedOvertime } from '@/services/attendance'
import { ATTENDANCE_STATUSES } from '@/data/constants'
import { cn, fmtDate, fmtMonth, today } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { CheckInCard } from './CheckInCard'
import { MonthGrid } from '../tools/MonthGrid'
import { shiftMonth, monthTitle } from './TasksPage'

const worked = (s: AttendanceStatus) => s === 'Present' || s === 'Half Day' || s === 'Overtime'

export function correctionForm(employeeId: string, date: string, projects: { id: string; name: string }[], record?: Attendance, asRequest = false) {
  openForm({
    title: asRequest ? 'Attendance request' : 'Attendance entry',
    fields: [
      { name: 'projectId', label: 'Building', type: 'select', options: projects.map((p) => ({ value: p.id, label: p.name })), required: true, full: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'status', label: 'Status', type: 'select', options: ATTENDANCE_STATUSES, required: true },
      { name: 'checkIn', label: 'Check-in', type: 'time', showIf: (v) => worked(v.status as AttendanceStatus) },
      { name: 'checkOut', label: 'Check-out', type: 'time', showIf: (v) => worked(v.status as AttendanceStatus) },
      { name: 'overtimeHours', label: 'Overtime hours', type: 'number', max: 12, showIf: (v) => worked(v.status as AttendanceStatus) },
      { name: 'note', label: 'Reason for manual entry', type: 'textarea', required: asRequest },
    ],
    initial: (record as unknown as Values) ?? { projectId: projects[0]?.id, date, status: 'Present', checkIn: '09:00', checkOut: '18:00', overtimeHours: 0 },
    onSubmit: (v) => {
      if (String(v.date) > today()) return 'Attendance cannot be marked for a future date'
      const isWork = worked(v.status as AttendanceStatus)
      return markAttendance({
        ...record,
        employeeId,
        projectId: String(v.projectId),
        date: String(v.date),
        status: v.status as AttendanceStatus,
        checkIn: isWork ? String(v.checkIn) || undefined : undefined,
        checkOut: isWork ? String(v.checkOut) || undefined : undefined,
        overtimeHours: isWork ? Number(v.overtimeHours) : 0,
        hours: undefined,
        note: String(v.note),
        approval: asRequest ? 'Pending' : 'Approved',
      })
    },
  })
}

function EmployeeMonth({ employeeId, month, onMonth }: { employeeId: string; month: string; onMonth: (m: string) => void }) {
  const t = useT()
  const { db, projectName } = useScope()
  const [day, setDay] = useState(today())
  const records = db.attendance.filter((a) => a.employeeId === employeeId && a.date.startsWith(month))
  const code: Record<string, string> = { Present: 'P', Absent: 'A', 'Half Day': 'H', 'Paid Leave': 'PL', 'Unpaid Leave': 'UL', 'Weekly Holiday': 'WH', Overtime: 'OT' }
  return (
    <Card>
      <div className="mb-2 flex items-center justify-between">
        <IconButton label="Previous month" onClick={() => onMonth(shiftMonth(month, -1))}><ChevronLeft size={18} /></IconButton>
        <h2 className="font-semibold">{monthTitle(month)}</h2>
        <IconButton label="Next month" onClick={() => onMonth(shiftMonth(month, 1))}><ChevronRight size={18} /></IconButton>
      </div>
      <p className="mb-2 text-sm text-muted">{t('Approved payable days')}: <b className="num">{payableDays(records)}</b> · {t('Overtime')}: <b className="num">{approvedOvertime(records)} h</b></p>
      <MonthGrid month={month} selected={day} onSelect={setDay} mark={(d) => { const r = records.find((x) => x.date === d); return r ? code[r.status] : undefined }} />
      <ul className="mt-3 space-y-1">
        {records.filter((r) => r.date === day).map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2 text-sm"><StatusBadge status={r.status} /><span className="num">{r.checkIn ?? '—'} → {r.checkOut ?? '—'}</span><span className="text-muted">{projectName(r.projectId)} · {t(r.approval)}{r.location ? ` · ${r.location}` : ''}</span></li>
        ))}
      </ul>
    </Card>
  )
}

export default function AttendancePage({ projectId }: PageProps) {
  const t = useT()
  const { db, user, eng, projects, projectName, employeeName } = useScope(projectId)
  const [params] = useSearchParams()
  const team = hasPermission(db, user, 'mark_team_attendance')
  const [view, setView] = useState<'day' | 'month' | 'mine'>(eng || projectId ? 'day' : 'mine')
  const [date, setDate] = useState(today())
  const [site, setSite] = useState(projectId ?? '')
  const [q, setQ] = useState('')
  const [only, setOnly] = useState(params.get('status') ?? '')
  const [month, setMonth] = useState(today().slice(0, 7))
  const [person, setPerson] = useState(user.employeeId ?? 'emp-1')

  const members = new Set((site ? projects.filter((p) => p.id === site) : projects).flatMap((p) => p.employeeIds))
  const records = db.attendance.filter((a) => a.date === date && (!site || a.projectId === site))
  const roster = db.employees.filter((e) => !e.archived && e.status !== 'Inactive' && (site ? members.has(e.id) || records.some((r) => r.employeeId === e.id) : eng || members.has(e.id)))
  const rowsFor = (e: Employee) => db.attendance.filter((a) => a.employeeId === e.id && a.date === date)
  const list = roster.filter((e) => e.name.toLowerCase().includes(q.toLowerCase())).filter((e) => {
    const r = rowsFor(e)
    if (only === 'Not marked') return r.length === 0
    return !only || r.some((x) => x.status === only)
  })
  const count = (f: (r: Attendance) => boolean) => records.filter((r) => roster.some((e) => e.id === r.employeeId) && f(r)).length
  const pending = records.filter((r) => r.approval === 'Pending' && roster.some((e) => e.id === r.employeeId))
  const unmarked = roster.filter((e) => rowsFor(e).length === 0)
  const siteFor = (e: Employee) => site || projects.find((p) => p.employeeIds.includes(e.id))?.id || projects[0]?.id
  const sites = projects.map((p) => ({ id: p.id, name: p.name }))

  const quick = (e: Employee, status: AttendanceStatus) => {
    const existing = rowsFor(e)[0]
    const isWork = worked(status)
    void run(() => markAttendance({
      ...existing, employeeId: e.id, projectId: existing?.projectId ?? siteFor(e)!, date, status,
      checkIn: isWork ? existing?.checkIn ?? '09:00' : undefined,
      checkOut: isWork ? existing?.checkOut ?? (date === today() ? undefined : status === 'Half Day' ? '13:00' : '18:00') : undefined,
      hours: undefined, approval: eng ? 'Approved' : 'Pending',
    }), `${e.name}: ${status}`)
  }
  const markAll = () =>
    askConfirm({
      title: 'Mark all present?', body: `${unmarked.length} employees without a record on this date will be marked present.`, success: 'Attendance saved',
      onConfirm: () => {
        const errors = unmarked.map((e) => markAttendance({ employeeId: e.id, projectId: siteFor(e)!, date, status: 'Present', checkIn: '09:00', checkOut: date === today() ? undefined : '18:00', approval: eng ? 'Approved' : 'Pending' })).filter(Boolean)
        return errors.length ? `${errors.length} could not be marked: ${errors[0]}` : null
      },
    })

  const report = () => {
    const people = db.employees.filter((e) => (eng ? true : team ? members.has(e.id) : e.id === user.employeeId))
    return {
      title: `${t('Attendance')} - ${fmtMonth(month)}`,
      filename: `attendance-${month}`,
      tables: [{
        columns: ['Employee', 'Designation', 'Present', 'Half day', 'Absent', 'Leave', 'Payable days', 'Overtime h'],
        rows: people.map((e) => {
          const r = db.attendance.filter((a) => a.employeeId === e.id && a.date.startsWith(month))
          const n = (...s: string[]) => r.filter((x) => s.includes(x.status)).length
          return [e.name, e.designation, n('Present', 'Overtime'), n('Half Day'), n('Absent'), n('Paid Leave', 'Unpaid Leave'), payableDays(r), approvedOvertime(r)]
        }),
      }],
    }
  }

  const tabs = [
    ...(!eng && !projectId ? [{ id: 'mine' as const, label: 'My attendance' }] : []),
    ...(eng || team || projectId ? [{ id: 'day' as const, label: 'Daily register' }, { id: 'month' as const, label: 'Calendar' }] : []),
  ]

  return (
    <div className="page-in">
      {!projectId && <PageHeader title="Attendance" actions={<ExportMenu build={report} />} />}
      {tabs.length > 1 && <Tabs className="mb-3 max-w-md" value={view} onChange={setView} tabs={tabs} />}

      {view === 'mine' && (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-3">
            <CheckInCard />
            <Button className="w-full" onClick={() => correctionForm(user.employeeId!, today(), sites, undefined, true)}><Pencil size={16} />{t('Request attendance correction')}</Button>
          </div>
          <EmployeeMonth employeeId={user.employeeId!} month={month} onMonth={setMonth} />
        </div>
      )}

      {view === 'month' && (
        <div className="space-y-3">
          <select className="field max-w-md" aria-label={t('Employee')} value={person} onChange={(e) => setPerson(e.target.value)}>
            {db.employees.filter((e) => eng || members.has(e.id) || e.id === user.employeeId).map((e) => <option key={e.id} value={e.id}>{e.name} · {e.designation}</option>)}
          </select>
          <div className="max-w-2xl"><EmployeeMonth employeeId={person} month={month} onMonth={setMonth} /></div>
        </div>
      )}

      {view === 'day' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input type="date" className="field !w-auto" max={today()} value={date} onChange={(e) => setDate(e.target.value || today())} aria-label={t('Date')} />
            {!projectId && (
              <select className="field !w-auto max-w-full min-w-0 flex-1 sm:flex-none" aria-label={t('Building')} value={site} onChange={(e) => setSite(e.target.value)}>
                <option value="">{t('All buildings')}</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
            <div className="relative min-w-40 flex-1">
              <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input className="field !pl-9" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search employee')} aria-label={t('Search employee')} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard label="Present" tone="green" value={count((r) => worked(r.status))} />
            <StatCard label="Absent" tone="red" value={count((r) => r.status === 'Absent')} />
            <StatCard label="Not marked" tone="amber" value={unmarked.length} />
            <StatCard label="Awaiting approval" value={pending.length} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="success" disabled={!unmarked.length} onClick={markAll}><CheckCheck size={17} />{t('Mark all present')}</Button>
            {eng && <Button disabled={!pending.length} onClick={() => { approveAttendance(pending.map((p) => p.id)) }}><Check size={17} />{t('Approve all pending')} ({pending.length})</Button>}
            <select className="field !w-auto" aria-label={t('Filter')} value={only} onChange={(e) => setOnly(e.target.value)}>
              <option value="">{t('All')}</option>
              {['Not marked', ...ATTENDANCE_STATUSES].map((s) => <option key={s} value={s}>{t(s)}</option>)}
            </select>
          </div>
          {list.length === 0 ? <Card><EmptyState title="No records found" /></Card> : (
            <ul className="grid gap-2 xl:grid-cols-2">
              {list.map((e) => {
                const rows = rowsFor(e)
                return (
                  <li key={e.id} className="card min-w-0 p-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={e.name} src={e.photo} />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold break-words">{e.name}</p>
                        <p className="text-xs text-muted">{e.designation}</p>
                      </div>
                      <IconButton label={`Edit attendance for ${e.name}`} onClick={() => correctionForm(e.id, date, sites, rows[0])}><Pencil size={16} /></IconButton>
                    </div>
                    {rows.map((r) => (
                      <p key={r.id} className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                        <StatusBadge status={r.status} />
                        <span className="num">{r.checkIn ?? '—'} → {r.checkOut ?? '…'}</span>
                        {r.overtimeHours > 0 && <span>OT {r.overtimeHours}h</span>}
                        <span className="min-w-0 truncate text-muted">{projectName(r.projectId)}</span>
                        {r.approval !== 'Approved' && <StatusBadge status={r.approval} />}
                        {eng && r.approval === 'Pending' && <><Button size="sm" variant="success" onClick={() => approveAttendance([r.id])}>{t('Approve')}</Button><Button size="sm" onClick={() => approveAttendance([r.id], 'Rejected')}>{t('Reject')}</Button></>}
                      </p>
                    ))}
                    <div role="group" aria-label={`${employeeName(e.id)} status`} className="mt-2 grid grid-cols-4 gap-1.5">
                      {(['Present', 'Half Day', 'Absent', 'Paid Leave'] as const).map((s) => (
                        <button key={s} type="button" aria-pressed={rows[0]?.status === s} onClick={() => quick(e, s)}
                          className={cn('min-h-10 rounded-lg border px-1 text-xs leading-tight font-semibold', rows[0]?.status === s ? 'border-navy bg-navy text-white dark:border-accent dark:bg-navy2' : 'border-line hover:bg-surface2')}>
                          {t(s)}
                        </button>
                      ))}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="text-xs text-muted">{t('Only approved attendance counts towards payroll and project labour cost.')} {fmtDate(date)}</p>
        </div>
      )}
    </div>
  )
}

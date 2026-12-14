import { useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { Badge, Button, Card, EmptyState, IconButton, PageHeader, Tabs } from '@/components/ui'
import { askConfirm, openForm } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { calendarEvents, type CalendarItem } from '@/services/calendar'
import { fmtDate, today, toISODate } from '@/utils/format'
import { useScope } from '../scope'
import { projectOptions } from '../forms'
import { monthTitle, shiftMonth } from '../work/TasksPage'
import { MonthGrid } from './MonthGrid'

const addEvent = (date: string) =>
  openForm({
    title: 'Add Event',
    fields: [
      { name: 'title', label: 'Title', required: true, full: true },
      { name: 'type', label: 'Type', type: 'select', options: ['Meeting', 'Site Visit', 'Reminder', 'Deadline', 'Delivery', 'Inspection'], required: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'time', label: 'Time', type: 'time' },
      { name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions() },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    initial: { type: 'Meeting', date },
    onSubmit: (v) => { useDb.getState().add('events', v as never) },
  })

export default function CalendarPage() {
  const t = useT()
  const { db, projectName } = useScope()
  const [view, setView] = useState<'month' | 'week' | 'agenda'>('month')
  const [day, setDay] = useState(today())
  const [month, setMonth] = useState(today().slice(0, 7))
  const [type, setType] = useState('')
  const all = calendarEvents(db)
  const items = type ? all.filter((e) => e.type === type) : all
  const on = (d: string) => items.filter((e) => e.date === d)
  const weekStart = startOfWeek(parseISO(day), { weekStartsOn: 1 })
  const week = Array.from({ length: 7 }, (_, i) => toISODate(addDays(weekStart, i)))
  const agenda = [...new Set(items.filter((e) => e.date >= today()).map((e) => e.date))].sort().slice(0, 21)

  const row = (e: CalendarItem) => (
    <li key={e.id} className="flex items-center gap-2 rounded-xl border border-line p-2.5">
      <Badge tone={e.type === 'Payment Due' ? 'amber' : e.type === 'Deadline' || e.type === 'Task' ? 'red' : 'blue'}>{t(e.type)}</Badge>
      <Link to={e.link} className="min-w-0 flex-1">
        <span className="block text-sm font-semibold break-words">{e.title}</span>
        <span className="block text-xs text-muted">{[e.time, e.projectId ? projectName(e.projectId) : ''].filter(Boolean).join(' · ')}</span>
      </Link>
      {e.custom && <IconButton label="Delete event" onClick={() => askConfirm({ title: 'Delete this event?', body: e.title, danger: true, confirmLabel: 'Delete', onConfirm: () => useDb.getState().remove('events', e.id) })}><Trash2 size={15} /></IconButton>}
    </li>
  )
  const dayList = (d: string) => (on(d).length ? <ul className="space-y-1.5">{on(d).map(row)}</ul> : <p className="py-2 text-sm text-muted">{t('Nothing scheduled')}</p>)
  const step = (n: number) => setDay(toISODate(addDays(parseISO(day), n)))

  return (
    <div className="page-in">
      <PageHeader title="Calendar" actions={<Button variant="primary" onClick={() => addEvent(day)}><Plus size={17} />{t('Add Event')}</Button>} />
      <div className="mb-3 flex flex-wrap gap-2">
        <Tabs className="min-w-0 flex-1 sm:max-w-sm" value={view} onChange={setView} tabs={[{ id: 'month', label: 'Month' }, { id: 'week', label: 'Week' }, { id: 'agenda', label: 'Agenda' }]} />
        <select className="field !w-auto" aria-label={t('Type')} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">{t('All')}</option>
          {[...new Set(all.map((e) => e.type))].sort().map((x) => <option key={x} value={x}>{t(x)}</option>)}
        </select>
      </div>
      {view === 'month' && (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Card>
            <div className="mb-2 flex items-center justify-between">
              <IconButton label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={18} /></IconButton>
              <h2 className="font-semibold">{monthTitle(month)}</h2>
              <IconButton label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={18} /></IconButton>
            </div>
            <MonthGrid month={month} selected={day} onSelect={setDay} count={(d) => on(d).length} />
          </Card>
          <Card><h2 className="mb-2 font-semibold">{fmtDate(day)}</h2>{dayList(day)}</Card>
        </div>
      )}
      {view === 'week' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <IconButton label="Previous week" onClick={() => step(-7)}><ChevronLeft size={18} /></IconButton>
            <h2 className="font-semibold">{fmtDate(week[0])} – {fmtDate(week[6])}</h2>
            <IconButton label="Next week" onClick={() => step(7)}><ChevronRight size={18} /></IconButton>
          </div>
          <div className="grid gap-2 lg:grid-cols-2">
            {week.map((d) => <Card key={d} className="!p-3"><h3 className="mb-1.5 text-sm font-bold">{t(format(parseISO(d), 'EEEE'))} · {fmtDate(d)}</h3>{dayList(d)}</Card>)}
          </div>
        </div>
      )}
      {view === 'agenda' && (
        <div className="max-w-2xl space-y-2">
          {agenda.length === 0 && <Card><EmptyState title="Nothing here yet" /></Card>}
          {agenda.map((d) => <Card key={d} className="!p-3"><h2 className="mb-1.5 text-sm font-bold">{fmtDate(d)}</h2>{dayList(d)}</Card>)}
        </div>
      )}
    </div>
  )
}

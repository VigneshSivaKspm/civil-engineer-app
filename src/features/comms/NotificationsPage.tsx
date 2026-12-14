import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellOff, CheckCheck, SlidersHorizontal } from 'lucide-react'
import { Button, Card, EmptyState, PageHeader, Tabs } from '@/components/ui'
import { openForm } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { partyOf } from '@/store/session'
import { cn, fmtDateTime } from '@/utils/format'
import { useScope } from '../scope'

export const NOTIFICATION_CATEGORIES = ['Tasks', 'Materials', 'Finance', 'Reports', 'Employees', 'Customer', 'General']

export function notificationPrefs() {
  const { db, setSettings } = useDb.getState()
  const muted = db.settings.app.muted
  openForm({
    title: 'Notification preferences',
    description: 'Choose which in-app notifications are created on this device.',
    fields: [{ name: 'on', label: 'Categories', type: 'multiselect', options: NOTIFICATION_CATEGORIES.map((c) => ({ value: c, label: c })) }],
    initial: { on: NOTIFICATION_CATEGORIES.filter((c) => !muted.includes(c)) },
    onSubmit: (v) => setSettings({ app: { ...db.settings.app, muted: NOTIFICATION_CATEGORIES.filter((c) => !(v.on as string[]).includes(c)) } }),
  })
}

export default function NotificationsPage() {
  const t = useT()
  const navigate = useNavigate()
  const { db, user } = useScope()
  const [filter, setFilter] = useState<'All' | 'Unread'>('All')
  const [category, setCategory] = useState('')
  const [limit, setLimit] = useState(30)
  const update = useDb((s) => s.update)
  const mine = db.notifications.filter((n) => n.userId === partyOf(user)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const unread = mine.filter((n) => !n.read)
  const rows = (filter === 'Unread' ? unread : mine).filter((n) => !category || n.category === category)
  return (
    <div className="page-in max-w-3xl">
      <PageHeader title="Notifications" actions={<>
        <Button onClick={notificationPrefs} aria-label={t('Preferences')}><SlidersHorizontal size={16} /><span className="max-sm:sr-only">{t('Preferences')}</span></Button>
        <Button variant="primary" disabled={!unread.length} onClick={() => unread.forEach((n) => update('notifications', n.id, { read: true }))}><CheckCheck size={16} />{t('Mark all read')}</Button>
      </>} />
      <div className="mb-3 flex flex-wrap gap-2">
        <Tabs className="min-w-0 flex-1 sm:max-w-xs" value={filter} onChange={setFilter} tabs={[{ id: 'All', label: 'All', count: mine.length }, { id: 'Unread', label: 'Unread', count: unread.length }]} />
        <select className="field !w-auto" aria-label={t('Category')} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">{t('All categories')}</option>
          {NOTIFICATION_CATEGORIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}
        </select>
      </div>
      {rows.length === 0 ? <Card><EmptyState title="No notifications" hint="Actions that need your attention will appear here." icon={<BellOff size={26} />} /></Card> : (
        <ul className="card divide-y divide-line overflow-hidden">
          {rows.slice(0, limit).map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => { update('notifications', n.id, { read: true }); navigate(n.link) }} className={cn('flex w-full items-start gap-3 p-3.5 text-left hover:bg-surface2', !n.read && 'bg-accent/6')}>
                <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', n.read ? 'bg-line' : 'bg-accent')} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className={cn('block text-sm break-words', n.read ? 'font-medium' : 'font-bold')}>{t(n.title)}{!n.read && <span className="sr-only"> ({t('Unread')})</span>}</span>
                  <span className="block text-sm break-words text-muted">{n.body}</span>
                  <span className="text-xs text-muted">{t(n.category)} · {fmtDateTime(n.createdAt)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {rows.length > limit && <Button className="mt-3 w-full" onClick={() => setLimit(limit + 30)}>{t('Show more')}</Button>}
    </div>
  )
}

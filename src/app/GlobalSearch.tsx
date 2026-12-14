import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import type { User } from '@/types'
import { Modal } from '@/components/ui/Modal'
import { EmptyState } from '@/components/ui'
import { useT } from '@/i18n'
import { useData } from '@/store/db'
import { visibleProjects } from '@/services/permissions'
import { NAV } from './nav'

export function GlobalSearch({ user, onClose }: { user: User; onClose: () => void }) {
  const t = useT()
  const db = useData()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const base = `/${user.role}`
  const projects = visibleProjects(db, user)
  const ids = new Set(projects.map((p) => p.id))
  const eng = user.role === 'engineer'
  const all: { group: string; title: string; sub: string; to: string }[] = [
    ...NAV[user.role].flatMap((g) => g.items).map((n) => ({ group: 'Screens', title: t(n.label), sub: n.label, to: n.to })),
    ...projects.map((p) => ({ group: 'Buildings', title: p.name, sub: `${p.city} · ${p.code}`, to: eng ? `${base}/buildings/${p.id}` : `${base}/buildings?id=${p.id}` })),
    ...(eng ? db.customers.map((c) => ({ group: 'Customers', title: c.name, sub: `${c.phone} · ${c.city}`, to: `${base}/customers/${c.id}` })) : []),
    ...(eng ? db.employees.map((e) => ({ group: 'Employees', title: e.name, sub: e.designation, to: `${base}/employees/${e.id}` })) : []),
    ...(user.role !== 'customer' ? db.tasks.filter((x) => ids.has(x.projectId) && (eng || x.assigneeId === user.employeeId)).map((x) => ({ group: 'Tasks', title: x.title, sub: db.projects.find((p) => p.id === x.projectId)?.name ?? '', to: `${base}/tasks?id=${x.id}` })) : []),
    ...(eng ? db.suppliers.map((s) => ({ group: 'Suppliers', title: s.company, sub: s.name, to: `${base}/suppliers?id=${s.id}` })) : []),
    ...(eng ? db.paymentRequests.map((r) => ({ group: 'Payments', title: `${r.number} · ${r.purpose}`, sub: db.customers.find((c) => c.id === r.customerId)?.name ?? '', to: `${base}/payments?id=${r.id}` })) : []),
  ]
  const term = q.trim().toLowerCase()
  const results = term ? all.filter((r) => `${r.title} ${r.sub}`.toLowerCase().includes(term)).slice(0, 30) : all.filter((r) => r.group === 'Screens').slice(0, 8)
  const go = (to: string) => {
    onClose()
    setTimeout(() => navigate(to), 0)
  }
  return (
    <Modal open onClose={onClose} title="Search" variant="full">
      <form className="relative mb-3" onSubmit={(e) => { e.preventDefault(); if (results[0]) go(results[0].to) }}>
        <Search size={17} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input autoFocus className="field !pl-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search buildings, people, tasks…')} aria-label={t('Search')} />
      </form>
      {results.length === 0 ? <EmptyState title="No records found" hint="Try a different search or filter." /> : (
        <ul className="divide-y divide-line">
          {results.map((r) => (
            <li key={`${r.group}-${r.to}-${r.title}`}>
              <button type="button" onClick={() => go(r.to)} className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left hover:bg-surface2">
                <span className="min-w-0"><span className="block text-sm font-semibold break-words">{r.title}</span><span className="text-xs text-muted">{r.sub}</span></span>
                <span className="shrink-0 text-xs text-muted">{t(r.group)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

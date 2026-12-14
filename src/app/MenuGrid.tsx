import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { User } from '@/types'
import { useT } from '@/i18n'
import { NAV } from './nav'

export function MenuGrid({ user, onPick }: { user: User; onPick?: () => void }) {
  const t = useT()
  const [q, setQ] = useState('')
  const term = q.trim().toLowerCase()
  return (
    <div className="space-y-4">
      <input type="search" className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Find a screen')} aria-label={t('Find a screen')} />
      {NAV[user.role].map((g) => {
        const items = g.items.filter((x) => !term || x.label.toLowerCase().includes(term) || t(x.label).toLowerCase().includes(term))
        return items.length ? (
          <section key={g.label}>
            <h2 className="mb-2 text-xs font-bold tracking-wide text-muted uppercase">{t(g.label)}</h2>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {items.map((x) => (
                <li key={x.to} className="min-w-0">
                  <Link to={x.to} onClick={onPick} className="card flex h-full min-h-22 flex-col items-center justify-center gap-1.5 p-2 text-center text-[12px] leading-tight font-semibold break-words">
                    <x.icon size={21} className="shrink-0 text-accent-dark dark:text-accent" />{t(x.label)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null
      })}
    </div>
  )
}

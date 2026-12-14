import { useEffect, useState, Suspense } from 'react'
import { Link, NavLink, Navigate, Outlet, useBlocker, useLocation, useNavigate } from 'react-router-dom'
import { domAnimation, LazyMotion, MotionConfig } from 'motion/react'
import * as m from 'motion/react-m'
import { ArrowLeft, Bell, ChevronDown, LogOut, PanelLeft, Plus, Search, Users } from 'lucide-react'
import type { Role, User } from '@/types'
import { Avatar, Button, IconButton, LoadingSkeleton, Logo } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { modalStack } from '@/components/ui/modalStack'
import { useT } from '@/i18n'
import { useData } from '@/store/db'
import { homeFor, partyOf, useSession, useUser } from '@/store/session'
import { useUI } from '@/store/ui'
import { cn } from '@/utils/format'
import { BOTTOM, NAV } from './nav'
import { QuickAdd } from './QuickAdd'
import { GlobalSearch } from './GlobalSearch'
import { OfflineIndicator } from './pwa'
import { MenuGrid } from './MenuGrid'
import { SwitchAccount } from './SwitchAccount'

/** Android-style back closes the top-most dialog before leaving the screen. */
function BackGuard() {
  const blocker = useBlocker(({ historyAction }) => historyAction === 'POP' && modalStack.size() > 0)
  useEffect(() => {
    if (blocker.state === 'blocked') {
      modalStack.closeTop()
      blocker.reset()
    }
  }, [blocker])
  return null
}

function ProfileMenu({ user, onClose }: { user: User; onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const logout = useSession((s) => s.logout)
  return (
    <Modal open onClose={onClose} title="Profile" variant="sheet">
      <div className="mb-3 flex items-center gap-3">
        <Avatar name={user.name} size={52} />
        <div className="min-w-0"><p className="font-bold">{user.name}</p><p className="text-sm break-words text-muted">{t(user.title)} · {user.email}</p></div>
      </div>
      <div className="mb-4 flex gap-2">
        <Button className="flex-1" onClick={() => { onClose(); setTimeout(() => navigate(user.role === 'engineer' ? '/engineer/settings' : `/${user.role}/profile`), 0) }}>{t(user.role === 'engineer' ? 'Settings' : 'Profile')}</Button>
        <Button className="flex-1" variant="danger" onClick={() => { onClose(); logout(); setTimeout(() => navigate('/login'), 0) }}><LogOut size={16} />{t('Logout')}</Button>
      </div>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-bold"><Users size={16} />{t('Switch Demo Account')}</h3>
      <SwitchAccount onDone={onClose} />
    </Modal>
  )
}

function Sidebar({ user, unread }: { user: User; unread: number }) {
  const t = useT()
  const collapsed = useUI((s) => s.sidebarCollapsed)
  const toggle = useUI((s) => s.toggleSidebar)
  const [q, setQ] = useState('')
  const [closed, setClosed] = useState<string[]>([])
  const term = q.trim().toLowerCase()
  return (
    <aside className={cn('sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface lg:flex', collapsed ? 'w-[76px]' : 'w-64')}>
      <div className={cn('flex h-16 items-center gap-2 border-b border-line px-3', collapsed && 'justify-center')}>
        {!collapsed && <Link to={homeFor(user)} className="min-w-0 flex-1 pl-1"><Logo size={32} /></Link>}
        <IconButton label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggle}><PanelLeft size={19} /></IconButton>
      </div>
      {!collapsed && (
        <div className="px-3 pt-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Find a screen')} aria-label={t('Find a screen')} className="field !min-h-9 !py-1.5 !text-sm" />
        </div>
      )}
      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {NAV[user.role].map((g) => {
          const items = g.items.filter((x) => !term || x.label.toLowerCase().includes(term) || t(x.label).toLowerCase().includes(term))
          if (!items.length) return null
          const shut = closed.includes(g.label) && !term && !collapsed
          return (
            <div key={g.label} className="mb-1">
              {collapsed ? <div className="mx-3 my-2 border-t border-line" /> : (
                <button type="button" aria-expanded={!shut} onClick={() => setClosed(shut ? closed.filter((x) => x !== g.label) : [...closed, g.label])}
                  className="flex min-h-8 w-full items-center justify-between px-3 text-[11px] font-bold tracking-wide text-muted uppercase">
                  {t(g.label)}<ChevronDown size={14} className={cn('transition-transform', shut && '-rotate-90')} />
                </button>
              )}
              {!shut && items.map((x) => (
                <NavLink key={x.to} to={x.to} end={x.to === homeFor(user)} title={t(x.label)} aria-label={t(x.label)}
                  className={({ isActive }) => cn('relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors', collapsed && 'justify-center', isActive ? 'bg-navy text-white dark:bg-navy2' : 'text-ink hover:bg-surface2')}>
                  <x.icon size={18} className="shrink-0" />
                  {!collapsed && <span className="min-w-0 flex-1 truncate">{t(x.label)}</span>}
                  {x.label === 'Notifications' && unread > 0 && <span className="num rounded-full bg-accent-dark px-1.5 text-[11px] text-white">{unread}</span>}
                </NavLink>
              ))}
            </div>
          )
        })}
      </nav>
    </aside>
  )
}

function Rail({ user, onMore }: { user: User; onMore: () => void }) {
  const t = useT()
  const items = BOTTOM[user.role].filter((x) => x.label !== 'More' && x.to !== '#add')
  const extra = NAV[user.role].flatMap((g) => g.items).filter((x) => !items.some((y) => y.to === x.to)).slice(0, 3)
  return (
    <aside className="sticky top-0 hidden h-dvh w-20 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-line bg-surface py-3 md:flex lg:hidden">
      <Link to={homeFor(user)} aria-label="BuildOne" className="mb-2"><Logo size={38} withText={false} /></Link>
      {[...items, ...extra].map((x) => (
        <NavLink key={x.to} to={x.to} end={x.to === homeFor(user)} className={({ isActive }) => cn('flex min-h-14 w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-center text-[10.5px] leading-tight font-semibold', isActive ? 'bg-navy text-white dark:bg-navy2' : 'text-muted hover:bg-surface2')}>
          <x.icon size={19} />{t(x.label)}
        </NavLink>
      ))}
      <button type="button" onClick={onMore} className="flex min-h-14 w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl text-[10.5px] font-semibold text-muted hover:bg-surface2">
        <PanelLeft size={19} />{t('More')}
      </button>
    </aside>
  )
}

export function AppShell({ role }: { role: Exclude<Role, 'family'> }) {
  const user = useUser()
  const location = useLocation()
  const navigate = useNavigate()
  const t = useT()
  const db = useData()
  const storageError = useUI((s) => s.storageError)
  const setStorageError = useUI((s) => s.setStorageError)
  const preview = useSession((s) => s.previewFamilyId)
  const setPreview = useSession((s) => s.setPreview)
  const [sheet, setSheet] = useState<'add' | 'search' | 'profile' | 'menu' | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSheet('search')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])

  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to="/unauthorized" replace />

  const home = homeFor(user)
  const unread = db.notifications.filter((n) => n.userId === partyOf(user) && !n.read).length
  const isHome = location.pathname === home
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(home))
  const family = db.family.find((f) => f.id === preview)

  return (
    <div className="flex min-h-dvh">
      <BackGuard />
      <Sidebar user={user} unread={unread} />
      <Rail user={user} onMore={() => setSheet('menu')} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top sticky top-0 z-30 border-b border-line bg-surface">
          <div className="flex h-14 items-center gap-1 px-2 md:h-16 md:px-5">
            {!isHome && <IconButton label="Back" className="md:hidden" onClick={back}><ArrowLeft size={20} /></IconButton>}
            <Link to={home} className={cn('md:hidden', isHome && 'pl-2')} aria-label="BuildOne"><Logo size={30} withText={isHome} /></Link>
            <button type="button" onClick={() => setSheet('search')} className="hidden h-11 w-full max-w-md items-center gap-2 rounded-xl border border-line px-3 text-sm text-muted md:flex">
              <Search size={16} /> <span className="truncate">{t('Search buildings, people, tasks…')}</span> <kbd className="ml-auto rounded border border-line px-1.5 text-xs whitespace-nowrap">Ctrl K</kbd>
            </button>
            <div className="ml-auto flex items-center gap-1">
              <OfflineIndicator />
              <IconButton label="Search" className="md:hidden" onClick={() => setSheet('search')}><Search size={20} /></IconButton>
              {role === 'engineer' && <Button variant="primary" className="whitespace-nowrap max-md:!hidden" onClick={() => setSheet('add')}><Plus size={17} />{t('Quick Actions')}</Button>}
              <Link to={`/${role}/notifications`} aria-label={`${t('Notifications')}${unread ? `, ${unread} unread` : ''}`} className="relative inline-flex size-11 items-center justify-center rounded-xl hover:bg-surface2">
                <Bell size={20} />
                {unread > 0 && <span className="num absolute top-1.5 right-1 min-w-4 rounded-full bg-accent-dark px-1 text-center text-[10px] leading-4 font-bold text-white">{unread > 99 ? '99+' : unread}</span>}
              </Link>
              <button type="button" onClick={() => setSheet('profile')} aria-label={t('Profile menu')} className="inline-flex size-11 items-center justify-center rounded-xl hover:bg-surface2"><Avatar name={user.name} size={34} /></button>
            </div>
          </div>
        </header>
        {storageError && (
          <div role="alert" className="flex flex-wrap items-center gap-2 bg-danger/12 px-4 py-2 text-sm font-medium text-danger">
            <span className="flex-1">{storageError}</span>
            <Button size="sm" onClick={() => setStorageError(null)}>{t('Dismiss')}</Button>
          </div>
        )}
        {family && (
          <div className="flex flex-wrap items-center gap-2 bg-info/12 px-4 py-2 text-sm font-medium text-info">
            <span className="flex-1">{t('Previewing as')} {family.name} ({family.relation})</span>
            <Button size="sm" onClick={() => setPreview(null)}>{t('Exit preview')}</Button>
          </div>
        )}
        <main id="main" className="mx-auto w-full max-w-[1600px] flex-1 px-3 pt-4 pb-[calc(92px+env(safe-area-inset-bottom))] md:px-6 md:pb-10">
          <Suspense fallback={<LoadingSkeleton />}>
            {/* A short fade between screens; skipped when the device asks for reduced motion. */}
            <LazyMotion features={domAnimation} strict>
              <MotionConfig reducedMotion="user">
                <m.div key={location.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
                  <Outlet />
                </m.div>
              </MotionConfig>
            </LazyMotion>
          </Suspense>
        </main>
      </div>

      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="grid h-16 grid-cols-5">
          {BOTTOM[role].map((x) => (
            <li key={x.to} className="flex min-w-0">
              {x.to === '#add' ? (
                <button type="button" onClick={() => setSheet('add')} aria-label={t('Quick Actions')} className="mx-auto -mt-5 flex size-14 items-center justify-center rounded-2xl bg-accent-dark text-white shadow-lg ring-4 ring-bg"><Plus size={26} /></button>
              ) : (
                <NavLink to={x.to} end={x.to === home} className={({ isActive }) => cn('flex w-full min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[11px] leading-tight font-semibold', isActive ? 'text-accent-dark dark:text-accent' : 'text-muted')}>
                  <x.icon size={21} /><span className="max-w-full truncate">{t(x.label)}</span>
                </NavLink>
              )}
            </li>
          ))}
        </ul>
      </nav>

      {sheet === 'add' && <QuickAdd onClose={() => setSheet(null)} />}
      {sheet === 'search' && <GlobalSearch user={user} onClose={() => setSheet(null)} />}
      {sheet === 'profile' && <ProfileMenu user={user} onClose={() => setSheet(null)} />}
      {sheet === 'menu' && (
        <Modal open onClose={() => setSheet(null)} title="Menu" variant="drawer"><MenuGrid user={user} onPick={() => setSheet(null)} /></Modal>
      )}
    </div>
  )
}

import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ChevronRight, Inbox, Loader2 } from 'lucide-react'
import { cn, initials, pct } from '@/utils/format'
import { useT } from '@/i18n'
import { artUrl } from '@/data/art'
import { getFile } from '@/services/storage/files'

type Variant = 'primary' | 'navy' | 'outline' | 'ghost' | 'danger' | 'success'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent-dark text-white hover:bg-[#a8380a]',
  navy: 'bg-navy text-white hover:bg-navy2 dark:bg-navy2 dark:hover:bg-[#22496d]',
  outline: 'border border-line bg-surface text-ink hover:bg-surface2',
  ghost: 'text-ink hover:bg-surface2',
  danger: 'bg-[#c81e1e] text-white hover:bg-[#a81818]',
  success: 'bg-[#15803d] text-white hover:bg-[#126c34]',
}

export function Button({ variant = 'outline', size = 'md', loading, className, children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; loading?: boolean }) {
  return (
    <button type="button" disabled={disabled || loading} {...rest}
      className={cn('inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors duration-150 disabled:opacity-55 select-none',
        size === 'sm' ? 'min-h-9 px-3 text-[13px] max-md:min-h-11' : 'min-h-11 px-4 text-sm', VARIANTS[variant], className)}>
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  )
}

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} {...rest} className={cn('inline-flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-surface2', className)}>
      {children}
    </button>
  )
}

export const Card = ({ className, children }: { className?: string; children: ReactNode }) => <div className={cn('card p-4 md:p-5', className)}>{children}</div>

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  const t = useT()
  return (
    <section className={cn('card min-w-0 p-4 md:p-5', className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{t(title)}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function MoreLink({ to, label = 'View all' }: { to: string; label?: string }) {
  const t = useT()
  return (
    <Link to={to} className="inline-flex min-h-9 shrink-0 items-center gap-0.5 text-[13px] font-semibold text-info">
      {t(label)} <ChevronRight size={15} />
    </Link>
  )
}

const TONES = {
  green: 'bg-success/12 text-success',
  amber: 'bg-warning/12 text-warning',
  red: 'bg-danger/12 text-danger',
  blue: 'bg-info/12 text-info',
  grey: 'bg-surface2 text-muted',
}
export type Tone = keyof typeof TONES
const STATUS_TONE: Record<string, Tone> = {}
const tone = (t: Tone, ...s: string[]) => s.forEach((x) => (STATUS_TONE[x] = t))
tone('green', 'Completed', 'Verified', 'Approved', 'Paid', 'Confirmed', 'Received', 'Published', 'Passed', 'Present', 'Active', 'Won', 'Resolved', 'Handed Over', 'Low', 'Ready', 'Free')
tone('amber', 'Pending', 'Waiting for Materials', 'Waiting for Approval', 'Partially Paid', 'Partially Received', 'Under Verification', 'Payment Submitted', 'Pending Verification', 'Half Day', 'Submitted', 'Submitted for Review', 'On Hold', 'On Leave', 'Alternatives Requested', 'Quoted', 'Medium', 'Maintenance', 'Negotiation', 'Returned', 'Work Done', 'Follow-up', 'Preparing', 'High', 'Paid Leave')
tone('red', 'Delayed', 'Overdue', 'Rejected', 'Failed', 'Disputed', 'Blocked', 'Absent', 'Urgent', 'Damaged', 'Lost', 'Reversed', 'Reopened', 'Low stock', 'Unpaid Leave')
tone('blue', 'Ongoing', 'In Progress', 'Requested', 'Viewed', 'Ordered', 'Assigned', 'Scheduled', 'Upcoming', 'Open', 'New', 'Site Visit', 'Quotation', 'Sent', 'Issued', 'Confirmed visit', 'In Use', 'In Repair', 'Overtime', 'Rescheduled')

export function Badge({ children, tone: t = 'grey', className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap', TONES[t], className)}>{children}</span>
}
export function StatusBadge({ status }: { status: string }) {
  const t = useT()
  return (
    <Badge tone={STATUS_TONE[status] ?? 'grey'}>
      <span className="size-1.5 rounded-full bg-current" />
      {t(status)}
    </Badge>
  )
}

export function ProgressBar({ value, label, color }: { value: number; label?: string; color?: string }) {
  const v = Math.max(0, Math.min(100, value || 0))
  return (
    <div role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Progress'} className="h-2 w-full overflow-hidden rounded-full bg-surface2">
      <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${v}%`, background: color ?? (v >= 100 ? 'var(--success)' : '#f97316') }} />
    </div>
  )
}

export function CircularProgress({ value, size = 132, label }: { value: number; size?: number; label?: string }) {
  const r = size / 2 - 9
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(100, value || 0))
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${pct(v)} ${label ?? 'complete'}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface2)" strokeWidth="11" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f97316" strokeWidth="11" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="num text-2xl font-bold">{pct(v)}</span>
        {label && <span className="text-xs text-muted">{label}</span>}
      </div>
    </div>
  )
}

export function Avatar({ name, src, size = 40 }: { name: string; src?: string; size?: number }) {
  if (src) return <Media src={src} alt={name} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full bg-navy font-semibold text-white dark:bg-navy2" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {initials(name)}
    </span>
  )
}

export function useFileUrl(id: string | undefined) {
  const [state, setState] = useState<{ id?: string; url?: string; failed?: boolean }>({})
  useEffect(() => {
    if (!id) return
    let url: string | undefined
    let alive = true
    getFile(id)
      .then((f) => {
        if (!alive) return
        if (!f) return setState({ id, failed: true })
        url = URL.createObjectURL(f.blob)
        setState({ id, url })
      })
      .catch(() => alive && setState({ id, failed: true }))
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [id])
  return state.id === id ? state : {}
}

/** Renders generated artwork ("art:…") or an uploaded file ("file:id"), never a broken image. */
export function Media({ src, alt, className, style, video }: { src?: string; alt: string; className?: string; style?: React.CSSProperties; video?: boolean }) {
  const fileId = src?.startsWith('file:') ? src.slice(5) : undefined
  const file = useFileUrl(fileId)
  if (fileId && !file.url && !file.failed) return <div className={cn('animate-pulse bg-surface2', className)} style={style} />
  const url = fileId ? file.url ?? artUrl('art:house:1:plan') : artUrl(src ?? 'art:house:0:plan')
  if (video && file.url) return <video src={file.url} controls className={className} style={style} aria-label={alt} />
  return <img src={url} alt={alt} className={className} style={style} loading="lazy" decoding="async" />
}

export function EmptyState({ title = 'Nothing here yet', hint, action, icon }: { title?: string; hint?: string; action?: ReactNode; icon?: ReactNode }) {
  const t = useT()
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <div className="mb-1 flex size-14 items-center justify-center rounded-2xl bg-surface2 text-muted">{icon ?? <Inbox size={26} />}</div>
      <p className="font-semibold">{t(title)}</p>
      {hint && <p className="max-w-sm text-sm text-muted">{t(hint)}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function ErrorState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-16 text-center">
      <AlertTriangle size={40} className="text-warning" />
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-sm text-muted">{message}</p>
      {action}
    </div>
  )
}

export const LoadingSkeleton = () => (
  <div className="space-y-3 p-4" aria-busy="true" aria-label="Loading">
    <div className="h-7 w-44 animate-pulse rounded-lg bg-surface2" />
    <div className="h-28 animate-pulse rounded-2xl bg-surface2" />
    <div className="grid grid-cols-2 gap-3">
      <div className="h-20 animate-pulse rounded-2xl bg-surface2" />
      <div className="h-20 animate-pulse rounded-2xl bg-surface2" />
    </div>
  </div>
)

export function Tabs<K extends string>({ tabs, value, onChange, className }: { tabs: { id: K; label: string; count?: number }[]; value: K; onChange: (id: K) => void; className?: string }) {
  const t = useT()
  return (
    <div role="tablist" className={cn('no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-xl bg-surface2 p-1', className)}>
      {tabs.map((x) => (
        <button key={x.id} role="tab" type="button" aria-selected={value === x.id} onClick={() => onChange(x.id)}
          className={cn('min-h-10 flex-1 shrink-0 rounded-lg px-3 text-sm font-semibold whitespace-nowrap transition-colors', value === x.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>
          {t(x.label)}
          {x.count !== undefined && <span className="num ml-1.5 text-xs opacity-70">{x.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function StatCard({ label, value, icon, tone: t = 'blue', to, hint }: { label: string; value: ReactNode; icon?: ReactNode; tone?: Tone; to?: string; hint?: string }) {
  const tr = useT()
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] leading-tight text-muted">{tr(label)}</span>
        {icon && <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', TONES[t])}>{icon}</span>}
      </div>
      <div className="num mt-1 text-xl font-bold break-words md:text-2xl">{value}</div>
      {hint && <div className="text-xs text-muted">{hint}</div>}
    </>
  )
  return to ? (
    <Link to={to} className="card block min-w-0 p-3.5 transition-colors hover:border-accent">{body}</Link>
  ) : (
    <div className="card min-w-0 p-3.5">{body}</div>
  )
}

export function KeyValues({ items, cols = 2 }: { items: [string, ReactNode][]; cols?: 1 | 2 | 3 }) {
  const t = useT()
  return (
    <dl className={cn('grid gap-x-4 gap-y-3', cols === 1 ? 'grid-cols-1' : cols === 2 ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-3')}>
      {items.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs text-muted">{t(k)}</dt>
          <dd className="text-sm font-medium break-words">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export function PageHeader({ title, subtitle, actions, crumbs }: { title: string; subtitle?: string; actions?: ReactNode; crumbs?: { label: string; to?: string }[] }) {
  const t = useT()
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {crumbs && (
          <nav aria-label="Breadcrumb" className="mb-1 hidden items-center gap-1 text-xs text-muted md:flex">
            {crumbs.map((c, i) => (
              <span key={c.label} className="flex items-center gap-1">
                {i > 0 && <ChevronRight size={12} />}
                {c.to ? <Link to={c.to} className="hover:text-ink">{t(c.label)}</Link> : <span>{t(c.label)}</span>}
              </span>
            ))}
          </nav>
        )}
        <h1 className="text-[21px] leading-tight font-bold break-words md:text-[28px]">{t(title)}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Logo({ size = 36, withText = true, light }: { size?: number; withText?: boolean; light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <img src="/favicon.svg" width={size} height={size} alt={withText ? '' : 'BuildOne'} className={light ? 'rounded-[22%] ring-1 ring-white/25' : undefined} />
      {withText && (
        <span className={cn('text-lg leading-none font-extrabold tracking-tight', light ? 'text-white' : 'text-brand-text')}>
          Build<span className="text-accent">One</span>
        </span>
      )}
    </span>
  )
}

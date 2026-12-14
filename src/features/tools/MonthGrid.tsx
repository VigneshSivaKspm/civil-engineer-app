import { cn, today } from '@/utils/format'
import { useT } from '@/i18n'

export function MonthGrid({ month, selected, onSelect, count, mark }: { month: string; selected?: string; onSelect: (d: string) => void; count?: (d: string) => number; mark?: (d: string) => string | undefined }) {
  const t = useT()
  const [y, m] = month.split('-').map(Number)
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7 // Monday first
  const days = new Date(y, m, 0).getDate()
  return (
    <div className="grid grid-cols-7 gap-1 text-center">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="text-[11px] font-semibold text-muted">{t(d)}</div>)}
      {Array.from({ length: lead }, (_, i) => <div key={`l${i}`} />)}
      {Array.from({ length: days }, (_, i) => {
        const date = `${month}-${String(i + 1).padStart(2, '0')}`
        const n = count?.(date) ?? 0
        const tone = mark?.(date)
        return (
          <button key={date} type="button" onClick={() => onSelect(date)} aria-pressed={selected === date} aria-label={`${date}${n ? `, ${n} items` : ''}${tone ? `, ${tone}` : ''}`}
            className={cn('flex min-h-11 min-w-0 flex-col items-center justify-center rounded-lg border text-sm',
              selected === date ? 'border-accent bg-accent/12 font-bold' : 'border-transparent hover:bg-surface2',
              date === today() && 'ring-1 ring-navy dark:ring-ink')}>
            <span className="num">{i + 1}</span>
            {n > 0 && <span className="num rounded-full bg-accent-dark px-1.5 text-[10px] leading-4 text-white">{n}</span>}
            {tone && <span className="text-[10px] leading-3 font-semibold text-muted">{tone}</span>}
          </button>
        )
      })}
    </div>
  )
}

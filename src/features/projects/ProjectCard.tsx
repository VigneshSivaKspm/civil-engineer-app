import { Link } from 'react-router-dom'
import { CalendarDays, MapPin } from 'lucide-react'
import type { Project } from '@/types'
import { Media, ProgressBar, StatusBadge } from '@/components/ui'
import { useData } from '@/store/db'
import { currentStage, weightedProgress } from '@/services/progress'
import { fmtDate, pct } from '@/utils/format'
import { useT } from '@/i18n'

export function ProjectCard({ project, to, actions = true }: { project: Project; to: string; actions?: boolean }) {
  const t = useT()
  const db = useData()
  const stages = db.stages.filter((s) => s.projectId === project.id)
  const progress = weightedProgress(stages)
  const stage = currentStage(stages)
  const customer = db.customers.find((c) => c.id === project.customerId)
  return (
    <article className="card flex h-full flex-col overflow-hidden">
      <Link to={to} className="relative block">
        <Media src={project.image} alt={project.name} className="aspect-[16/9] w-full object-cover" />
        <span className="absolute top-2 left-2 rounded-md bg-surface"><StatusBadge status={project.status} /></span>
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="min-w-0">
          <h3 className="text-[15px] leading-snug font-semibold break-words"><Link to={to} className="hover:text-info">{project.name}</Link></h3>
          <p className="text-[13px] break-words text-muted">{customer?.name}</p>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted"><MapPin size={13} /> {project.city} <CalendarDays size={13} className="ml-2" /> {fmtDate(project.endDate)}</p>
        <div className="mt-auto">
          <div className="mb-1 flex items-center justify-between gap-2 text-xs">
            <span className="min-w-0 truncate text-muted">{t(stage?.title ?? 'Planning and Design')}</span>
            <span className="num font-bold">{pct(progress)}</span>
          </div>
          <ProgressBar value={progress} label={`${project.name} progress`} />
        </div>
        {actions && (
          <div className="flex gap-2 pt-1 text-[13px] font-semibold text-info">
            <Link className="inline-flex min-h-9 items-center" to={to}>{t('View')}</Link>
            <Link className="ml-auto inline-flex min-h-9 items-center" to={`${to}?tab=tasks`}>{t('Tasks')}</Link>
            <Link className="ml-3 inline-flex min-h-9 items-center" to={`${to}?tab=payments`}>{t('Payments')}</Link>
          </div>
        )}
      </div>
    </article>
  )
}

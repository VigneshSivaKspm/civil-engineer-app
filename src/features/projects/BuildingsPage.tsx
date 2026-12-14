import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Project } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { archiveActions } from '@/components/common/crud'
import { Media } from '@/components/ui'
import { PROJECT_STATUSES } from '@/data/constants'
import { weightedProgress } from '@/services/progress'
import { revisedContract } from '@/services/finance'
import { pct } from '@/utils/format'
import { useScope } from '../scope'
import { ProjectCard } from './ProjectCard'

export default function BuildingsPage() {
  const { db, user, projects, eng, customerName } = useScope()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const base = `/${user.role}`
  const progress = (p: Project) => weightedProgress(db.stages.filter((s) => s.projectId === p.id))
  const bucket = (p: Project) => {
    const v = progress(p)
    return v === 0 ? 'Not started' : v < 25 ? '1–24%' : v < 50 ? '25–49%' : v < 75 ? '50–74%' : v < 100 ? '75–99%' : '100%'
  }
  const rows = eng ? db.projects : projects
  const wanted = params.get('id')
  return (
    <ResourcePage<Project>
      title={eng ? 'Buildings' : 'My Buildings'}
      rows={rows}
      name={(p) => p.name}
      sub={(p) => `${p.code} · ${p.city}`}
      status={(p) => p.status}
      tabs={PROJECT_STATUSES}
      lead={(p) => <Media src={p.image} alt="" className="size-11 shrink-0 rounded-lg object-cover" />}
      columns={[
        { label: 'Customer', value: (p) => customerName(p.customerId) },
        { label: 'Location', value: (p) => p.city },
        { label: 'Type', value: (p) => p.type },
        ...(eng ? [{ label: 'Contract value', value: (p: Project) => revisedContract(db, p), kind: 'money' as const }] : []),
        { label: 'Progress', value: progress, render: (p) => <span className="num font-semibold">{pct(progress(p))}</span> },
        { label: 'Expected completion', value: (p) => p.endDate, kind: 'date' },
        { label: 'Status', value: (p) => p.status, kind: 'status' },
      ]}
      filters={[
        { label: 'Customer', get: (p) => customerName(p.customerId) },
        { label: 'Location', get: (p) => p.city },
        { label: 'Building type', get: (p) => p.type },
        { label: 'Progress', get: bucket },
      ]}
      linkTo={eng ? (p) => `${base}/buildings/${p.id}` : undefined}
      card={(p) => <ProjectCard project={p} actions={eng} to={eng ? `${base}/buildings/${p.id}` : `${base}/buildings?id=${p.id}`} />}
      add={eng ? { label: 'Add Building', onClick: () => navigate('/engineer/buildings/new') } : undefined}
      actions={eng ? archiveActions('projects') : undefined}
      detail={wanted && !eng ? (p) => (
        <div className="space-y-3">
          <Media src={p.image} alt={p.name} className="aspect-video w-full rounded-xl object-cover" />
          <p className="text-sm">{p.description}</p>
          <p className="text-sm"><b>Site:</b> {p.address}, {p.city} {p.pin}</p>
          <p className="text-sm"><b>Specifications:</b> {p.specifications}</p>
          <p className="text-sm"><b>Area:</b> {p.builtUpArea} {p.areaUnit} · {p.floors} floor(s) · {p.rooms} rooms</p>
        </div>
      ) : undefined}
    />
  )
}

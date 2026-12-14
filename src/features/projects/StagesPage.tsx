import { useSearchParams } from 'react-router-dom'
import { Card, EmptyState, PageHeader } from '@/components/ui'
import { useT } from '@/i18n'
import { useScope } from '../scope'
import { StageList } from './StageList'

export default function StagesPage() {
  const t = useT()
  const { projects } = useScope()
  const [params, setParams] = useSearchParams()
  const id = projects.find((p) => p.id === params.get('building'))?.id ?? projects.find((p) => p.status === 'Ongoing')?.id ?? projects[0]?.id
  return (
    <div className="page-in">
      <PageHeader title="Construction Stages" />
      {!id ? <Card><EmptyState title="No buildings yet" /></Card> : (
        <>
          <select className="field mb-3 max-w-md" aria-label={t('Building')} value={id} onChange={(e) => setParams({ building: e.target.value }, { replace: true })}>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <StageList key={id} projectId={id} />
        </>
      )}
    </div>
  )
}

import { PageHeader } from '@/components/ui'
import { useUser } from '@/store/session'
import { MenuGrid } from './MenuGrid'

export default function MorePage() {
  const user = useUser()!
  return (
    <div className="page-in">
      <PageHeader title="More" />
      <MenuGrid user={user} />
    </div>
  )
}

import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Avatar } from '@/components/ui'
import { useT } from '@/i18n'
import { useData } from '@/store/db'
import { homeFor, useSession, useUser } from '@/store/session'

const DEMO = ['user-eng', 'user-emp', 'user-cus']

export function SwitchAccount({ onDone }: { onDone?: () => void }) {
  const t = useT()
  const db = useData()
  const current = useUser()
  const navigate = useNavigate()
  const loginAs = useSession((s) => s.loginAs)
  return (
    <ul className="space-y-2">
      {db.users.filter((u) => DEMO.includes(u.id)).sort((a, b) => DEMO.indexOf(a.id) - DEMO.indexOf(b.id)).map((u) => (
        <li key={u.id}>
          <button type="button" disabled={u.id === current?.id}
            onClick={() => { onDone?.(); loginAs(u.id); navigate(homeFor(u), { replace: true }); toast.success(`${t('Signed in as')} ${u.name}`) }}
            className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-line p-2.5 text-left hover:border-accent disabled:border-accent disabled:bg-accent/8">
            <Avatar name={u.name} />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{u.name}</span><span className="text-xs text-muted">{t(u.title)}</span></span>
            {u.id === current?.id && <span className="text-xs font-semibold text-success">{t('Current')}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}

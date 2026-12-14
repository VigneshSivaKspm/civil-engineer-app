import { Link, useRouteError } from 'react-router-dom'
import { Button, ErrorState } from '@/components/ui'
import { homeFor, useUser } from '@/store/session'

function HomeButton() {
  const user = useUser()
  return <Link to={user ? homeFor(user) : '/login'}><Button variant="primary">{user ? 'Go to home' : 'Sign in'}</Button></Link>
}

export const NotFoundPage = () => <ErrorState title="Page not found" message="The address may be wrong or the record was removed." action={<HomeButton />} />

export const UnauthorizedPage = () => <ErrorState title="You do not have access" message="This screen belongs to another role. Switch the demo account to view it." action={<HomeButton />} />

/** Shown when a screen throws while loading or rendering. */
export function RouteError() {
  const error = useRouteError()
  console.error(error)
  const stale = error instanceof Error && /dynamically imported module|Loading chunk|Importing a module/i.test(error.message)
  return (
    <ErrorState
      title="Something went wrong"
      message={stale ? 'A newer version of the app is available, or this screen could not be loaded. Reload to try again.' : 'This screen could not be shown. Your saved data is not affected.'}
      action={<div className="flex gap-2"><Button variant="primary" onClick={() => window.location.reload()}>Retry</Button><Button onClick={() => window.location.assign('/')}>Go to home</Button></div>}
    />
  )
}

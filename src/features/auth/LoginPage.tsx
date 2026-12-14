import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Info } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, Button, IconButton, Logo } from '@/components/ui'
import { FormField } from '@/components/ui/fields'
import { openForm } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { useData, useDb } from '@/store/db'
import { homeFor, useSession, useUser } from '@/store/session'
import { useUI } from '@/store/ui'

const DEMO = ['user-eng', 'user-emp', 'user-cus']

/** Geometric building-under-construction drawing for the sign-in screen. */
function ConstructionArt() {
  return (
    <svg viewBox="0 0 400 260" className="w-full max-w-lg" role="img" aria-label="Illustration of a building under construction">
      <g stroke="#ffffff" strokeOpacity="0.12">{Array.from({ length: 11 }, (_, i) => <path key={i} d={`M${i * 40} 0V260M0 ${i * 26}H400`} />)}</g>
      <rect x="70" y="100" width="150" height="130" fill="#183B56" stroke="#8fb4d6" />
      {[0, 1, 2].map((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={84 + c * 46} y={114 + r * 38} width="30" height="24" rx="2" fill={(r + c) % 2 ? '#F97316' : '#2a5578'} />))}
      <g stroke="#cfe0ef" strokeWidth="2" fill="none"><path d="M70 100V70M120 100V62M170 100V70M220 100V62M70 78H220" /></g>
      <g stroke="#F97316" strokeWidth="5" fill="none" strokeLinecap="round"><path d="M300 230V40M300 40H150M300 40l45 26M300 40l-22 34" /></g>
      <path d="M170 40V74" stroke="#cfe0ef" strokeWidth="2" /><rect x="156" y="74" width="28" height="16" fill="#F97316" />
      <path d="M30 231H370" stroke="#8fb4d6" strokeWidth="3" />
    </svg>
  )
}

export default function LoginPage() {
  const t = useT()
  const navigate = useNavigate()
  const current = useUser()
  const db = useData()
  const login = useSession((s) => s.login)
  const loginAs = useSession((s) => s.loginAs)
  const { lang, setLang } = useUI()
  const [id, setId] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')

  if (current) return <Navigate to={homeFor(current)} replace />

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!id.trim() || !password) return setError('Enter your email or mobile number and password')
    const user = login(id, password, remember)
    if (!user) return setError('Those details do not match a demo account')
    navigate(homeFor(user), { replace: true })
  }
  const forgot = () =>
    openForm({
      title: 'Forgot password (demo)',
      description: 'No email or SMS is sent. This demo resets the password on this device.',
      fields: [
        { name: 'email', label: 'Registered email', type: 'email', required: true },
        { name: 'password', label: 'New password', type: 'password', required: true },
        { name: 'confirm', label: 'Confirm new password', type: 'password', required: true },
      ],
      submitLabel: 'Reset password',
      success: 'Password updated on this device',
      onSubmit: (v) => {
        const user = db.users.find((u) => u.email.toLowerCase() === String(v.email).toLowerCase())
        if (!user) return 'No demo account uses that email'
        if (String(v.password).length < 6) return 'Use at least 6 characters'
        if (v.password !== v.confirm) return 'The passwords do not match'
        useDb.getState().update('users', user.id, { password: String(v.password) })
      },
    })

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="blueprint hidden flex-col justify-between p-10 text-white lg:flex">
        <Logo size={44} light />
        <ConstructionArt />
        <div>
          <p className="text-3xl font-extrabold">Construction Made Simple.</p>
          <p className="mt-2 text-white/70">Projects, people, materials and money in one place.</p>
          <p className="mt-6 text-xs text-white/50">Developed by Legendary One</p>
        </div>
      </div>
      <main className="flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          <div className="mb-5 flex items-center justify-between gap-3">
            <span className="lg:invisible"><Logo size={40} /></span>
            <Button size="sm" onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}>{lang === 'en' ? 'தமிழ்' : 'English'}</Button>
          </div>
          <h1 className="text-2xl font-bold">{t('Sign in')}</h1>
          <p className="mb-4 text-sm text-muted">{t('Construction Made Simple.')}</p>
          <form className="space-y-3" onSubmit={submit} noValidate>
            <FormField label="Email or mobile number" htmlFor="login-id">
              <input id="login-id" className="field" autoComplete="username" value={id} onChange={(e) => { setId(e.target.value); setError('') }} />
            </FormField>
            <FormField label="Password" htmlFor="login-password">
              <div className="relative">
                <input id="login-password" className="field !pr-12" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setError('') }} />
                <IconButton label={show ? 'Hide password' : 'Show password'} className="absolute top-0 right-0" onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</IconButton>
              </div>
            </FormField>
            {error && <p role="alert" className="text-sm font-medium text-danger">{t(error)}</p>}
            <div className="flex items-center justify-between gap-2">
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-5 accent-[#c2410c]" checked={remember} onChange={(e) => setRemember(e.target.checked)} />{t('Remember me')}</label>
              <button type="button" onClick={forgot} className="min-h-11 text-sm font-semibold text-info">{t('Forgot password?')}</button>
            </div>
            <Button type="submit" variant="primary" className="w-full">{t('Sign in')}</Button>
          </form>

          <h2 className="mt-6 mb-2 text-sm font-bold">{t('Demo accounts')}</h2>
          <ul className="space-y-2">
            {DEMO.map((uid) => db.users.find((u) => u.id === uid)).filter((u) => !!u).map((u) => (
              <li key={u.id}>
                <button type="button" onClick={() => { loginAs(u.id, remember); navigate(homeFor(u), { replace: true }); toast.success(`${t('Signed in as')} ${u.name}`) }}
                  className="card flex w-full items-center gap-3 p-3 text-left hover:border-accent">
                  <Avatar name={u.name} />
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{u.name} · {t(u.title)}</span><span className="block text-xs break-all text-muted">{u.email}</span></span>
                  <span className="shrink-0 text-xs font-bold text-info">{t('Open')}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-start gap-2 rounded-xl bg-info/10 p-3 text-xs text-info">
            <Info size={15} className="shrink-0" />{t('Local demo: there is no server and no real sign-in security. All data stays in this browser. Demo password: demo123.')}
          </p>
        </div>
      </main>
    </div>
  )
}

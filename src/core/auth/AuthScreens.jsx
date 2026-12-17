import { useState } from 'react'
import { Loader2, LogOut, UserX } from 'lucide-react'
import { supabase } from '../supabase'
import { BrandTagline, LogoMark, Wordmark } from '../brand/Logo'
import { useToast } from '../toast'

function Frame({ children }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm p-8">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <LogoMark size={44} />
          <Wordmark className="text-[22px]" />
          <p className="text-xs"><BrandTagline /></p>
        </div>
        {children}
      </div>
    </div>
  )
}

const MESSAGES = {
  'Invalid login credentials': 'Correo o contraseña incorrectos',
  'Email not confirmed': 'Tu correo aún no está confirmado',
}

export function LoadingScreen({ text = 'Cargando…' }) {
  return (
    <Frame>
      <p className="flex items-center justify-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin text-blue-600" /> {text}
      </p>
    </Frame>
  )
}

export function LoginScreen() {
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (err) setError(MESSAGES[err.message] ?? err.message)
  }

  const forgot = async () => {
    if (!email.trim()) return setError('Escribe tu correo y vuelve a pulsar.')
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + window.location.pathname,
    })
    if (err) return setError(err.message)
    toast('Si el correo existe, te llegará un enlace para elegir una contraseña nueva.')
  }

  return (
    <Frame>
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="label">Correo</span>
          <input className="input mt-1" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block">
          <span className="label">Contraseña</span>
          <input className="input mt-1" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full justify-center" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Entrar
        </button>
        <button type="button" onClick={forgot} className="w-full text-center text-xs font-medium text-blue-600 hover:text-blue-800">
          ¿Olvidaste tu contraseña?
        </button>
      </form>
    </Frame>
  )
}

export function SetPasswordScreen({ onDone }) {
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (pw !== pw2) return setError('Las contraseñas no coinciden')
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (err) return setError(err.message)
    window.history.replaceState(null, '', window.location.pathname)
    toast('Contraseña guardada')
    onDone()
  }

  return (
    <Frame>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-slate-700">Elige tu contraseña para entrar.</p>
        <label className="block">
          <span className="label">Nueva contraseña</span>
          <input className="input mt-1" type="password" minLength={8} autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} />
        </label>
        <label className="block">
          <span className="label">Repítela</span>
          <input className="input mt-1" type="password" minLength={8} autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full justify-center" disabled={busy}>Guardar y entrar</button>
      </form>
    </Frame>
  )
}

/** La cuenta existe pero no está vinculada a ningún integrante activo. */
export function NotLinkedScreen({ profile, error, onRetry }) {
  return (
    <Frame>
      <div className="space-y-3 text-center">
        <UserX className="mx-auto h-8 w-8 text-amber-600" />
        <p className="font-semibold text-slate-900">
          {profile?.linked && profile.active === false ? 'Tu acceso está desactivado' : 'Tu cuenta aún no tiene acceso'}
        </p>
        <p className="text-sm text-slate-600">
          {error
            ? error
            : <>Pide al líder que escriba <b className="mono-sm">{profile?.email || 'tu correo'}</b> en tu ficha de <b>Equipo</b> y vuelve a intentarlo.</>}
        </p>
        <div className="flex justify-center gap-2">
          <button className="btn-primary" onClick={onRetry}>Reintentar</button>
          <button className="btn-secondary" onClick={() => supabase.auth.signOut()}>
            <LogOut className="h-4 w-4" /> Salir
          </button>
        </div>
      </div>
    </Frame>
  )
}

export function NotConfiguredScreen() {
  return (
    <Frame>
      <p className="text-sm text-slate-700">
        Falta configurar Supabase: define <code className="mono-sm">VITE_SUPABASE_URL</code> y{' '}
        <code className="mono-sm">VITE_SUPABASE_PUBLISHABLE_KEY</code> (ver README).
      </p>
    </Frame>
  )
}

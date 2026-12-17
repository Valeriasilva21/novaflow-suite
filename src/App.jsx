import { useCallback, useEffect, useState } from 'react'
import { MODULES } from './modules'
import { isSupabaseConfigured } from './core/supabase'
import { SuiteContext, useAuthState, useSuiteValue } from './core/SuiteContext'
import Shell, { ModuleProviders, visibleViews } from './core/shell/Shell'
import { makePermissions } from './core/permissions'
import { LoadingScreen, LoginScreen, NotConfiguredScreen, NotLinkedScreen, SetPasswordScreen } from './core/auth/AuthScreens'
import Backdrop from './modules/workload/components/layout/Backdrop'

// Navegación por hash (#/modulo/vista): funciona en GitHub Pages sin configurar el servidor.
const readHash = () => {
  const [, moduleId, viewId] = window.location.hash.match(/^#\/([\w-]+)(?:\/([\w-]+))?/) ?? []
  return { moduleId, viewId }
}

function resolve(route, can) {
  const mod = MODULES.find((m) => m.id === route.moduleId) ?? MODULES[0]
  const views = visibleViews(mod, can)
  const view = views.find((v) => v.id === route.viewId) ?? views.find((v) => v.id === mod.defaultView?.(can)) ?? views[0]
  return { module: mod, view }
}

/** Aplicación independiente: el mismo sistema que un ERP podría montar por módulos. */
export default function App() {
  if (!isSupabaseConfigured) return <NotConfiguredScreen />
  return <Authenticated />
}

function Authenticated() {
  const auth = useAuthState()
  const [route, setRoute] = useState(readHash)

  useEffect(() => {
    const onHash = () => setRoute(readHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const navigate = useCallback((moduleId, viewId) => {
    window.location.hash = `#/${moduleId}${viewId ? `/${viewId}` : ''}`
    window.scrollTo({ top: 0 })
  }, [])

  const suite = useSuiteValue({ session: auth.session, profile: auth.profile, navigate })

  let screen
  if (auth.session === undefined) screen = <LoadingScreen />
  else if (auth.mustSetPassword && auth.session) screen = <SetPasswordScreen onDone={auth.passwordSet} />
  else if (!auth.session) screen = <LoginScreen />
  else if (!auth.profile && !auth.error) screen = <LoadingScreen text="Cargando tu perfil…" />
  else if (auth.error || !auth.profile.linked || auth.profile.active === false)
    screen = <NotLinkedScreen profile={auth.profile} error={auth.error} onRetry={auth.reloadProfile} />

  return (
    <SuiteContext.Provider value={suite}>
      <Backdrop />
      {screen ?? (
        <ModuleProviders modules={MODULES}>
          <Shell modules={MODULES} current={resolve(route, makePermissions(auth.profile))} />
        </ModuleProviders>
      )}
    </SuiteContext.Provider>
  )
}

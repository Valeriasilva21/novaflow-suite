import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { makePermissions } from './permissions'

/**
 * Contexto que el sistema (o un ERP anfitrión) entrega a cada módulo:
 *   supabase    cliente con la sesión del usuario
 *   session     sesión de Supabase Auth
 *   profile     { member_id, name, access_role, email, linked, active }
 *   can         permisos derivados del rol (core/permissions.js)
 *   signOut()   cerrar sesión
 *   navigate(moduleId, viewId)   ir a otra vista (de este u otro módulo)
 * Un ERP propio puede montar los módulos con su propio <SuiteContext.Provider>.
 */
export const SuiteContext = createContext(null)

export function useSuite() {
  const ctx = useContext(SuiteContext)
  if (!ctx) throw new Error('useSuite debe usarse dentro del sistema (SuiteContext)')
  return ctx
}

// Los enlaces de invitación y de recuperación llegan con el tipo en el hash.
// Se lee antes de que supabase-js lo consuma y limpie la URL.
const AUTH_LINK_TYPE = new URLSearchParams(window.location.hash.slice(1)).get('type')

/** Gestiona la sesión y el perfil (vínculo con el integrante y su rol). */
export function useAuthState() {
  const [session, setSession] = useState(undefined) // undefined = cargando
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState(null)
  const [mustSetPassword, setMustSetPassword] = useState(AUTH_LINK_TYPE === 'invite' || AUTH_LINK_TYPE === 'recovery')

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(({ data }) => alive && setSession(data.session ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s ?? null)
      if (event === 'PASSWORD_RECOVERY') setMustSetPassword(true)
      if (event === 'SIGNED_OUT') setProfile(null)
    })
    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const loadProfile = useCallback(async () => {
    setError(null)
    const { data, error: err } = await supabase.rpc('suite_profile')
    if (err) {
      setError(err.message)
      return
    }
    setProfile(data)
  }, [])

  const userId = session?.user?.id
  useEffect(() => {
    if (userId) loadProfile()
    else setProfile(null)
  }, [userId, loadProfile])

  return {
    session,
    profile,
    error,
    reloadProfile: loadProfile,
    mustSetPassword,
    passwordSet: () => setMustSetPassword(false),
  }
}

/** Valor del contexto a partir del estado de sesión. */
export function useSuiteValue({ session, profile, navigate }) {
  return useMemo(
    () => ({
      supabase,
      session,
      profile,
      can: makePermissions(profile),
      signOut: () => supabase.auth.signOut(),
      navigate,
    }),
    [session, profile, navigate],
  )
}

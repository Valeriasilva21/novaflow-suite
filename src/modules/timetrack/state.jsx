import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useSuite } from '../../core/SuiteContext'
import { useToast } from '../../core/toast'
import { createApi } from './api'

const TimetrackContext = createContext(null)
export const useTimetrack = () => useContext(TimetrackContext)

/**
 * Estado compartido por las vistas del módulo: cliente de datos, catálogo
 * (proyectos, interfaces e integrantes de Carga de trabajo), temporizador en
 * marcha y un reloj que late cada segundo mientras corre.
 */
export function TimetrackProvider({ children }) {
  const { supabase, session, profile } = useSuite()
  const toast = useToast()
  const userId = session?.user?.id
  const api = useMemo(() => createApi(supabase, userId), [supabase, userId])
  const [catalog, setCatalog] = useState(null)
  const [runningEntry, setRunning] = useState(undefined)
  const [now, setNow] = useState(Date.now())
  const [version, setVersion] = useState(0) // sube cuando cambian los registros

  const loadCatalog = useCallback(async () => {
    try {
      setCatalog(await api.catalog())
    } catch (err) {
      toast(err.message, 'error')
    }
  }, [api, toast])

  const refreshRunning = useCallback(async () => {
    try {
      setRunning(await api.running())
    } catch (err) {
      toast(err.message, 'error')
    }
  }, [api, toast])

  useEffect(() => {
    loadCatalog()
    refreshRunning()
  }, [loadCatalog, refreshRunning])

  useEffect(() => {
    if (!runningEntry) {
      document.title = 'novaFlow'
      return undefined
    }
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [runningEntry])

  /** Ejecuta una acción, avisa del resultado y refresca lo que dependa de los registros. */
  const run = useCallback(
    async (fn, okMsg) => {
      try {
        const r = await fn(api)
        if (okMsg) toast(okMsg)
        await refreshRunning()
        setVersion((v) => v + 1)
        return r
      } catch (err) {
        toast(err.message, 'error')
        throw err
      }
    },
    [api, toast, refreshRunning],
  )

  const index = useMemo(() => {
    if (!catalog) return null
    const by = (list) => Object.fromEntries(list.map((x) => [x.id, x]))
    return {
      projects: by(catalog.projects),
      integrations: by(catalog.integrations),
      members: by(catalog.members),
      memberByUser: Object.fromEntries(catalog.members.filter((m) => m.user_id).map((m) => [m.user_id, m])),
    }
  }, [catalog])

  const value = useMemo(
    () => ({ api, catalog, index, reloadCatalog: loadCatalog, running: runningEntry, now, run, version, memberId: profile?.member_id }),
    [api, catalog, index, loadCatalog, runningEntry, now, run, version, profile?.member_id],
  )
  return <TimetrackContext.Provider value={value}>{children}</TimetrackContext.Provider>
}

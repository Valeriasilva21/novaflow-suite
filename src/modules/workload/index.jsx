import { createContext, useContext, useMemo, useState } from 'react'
import { SquareKanban } from 'lucide-react'
import { useSuite } from '../../core/SuiteContext'
import { usePersistentState } from '../../core/lib/usePersistentState'
import { StoreProvider } from './store/StoreProvider'
import { useStore } from './store/useStore'
import { currentWeekISO } from './lib/date'
import { NAV_ITEMS, WeekPicker } from './components/layout/Layout'
import { SyncCard, SyncPill } from './components/layout/SyncStatus'
import Dashboard from './components/dashboard/Dashboard'
import KanbanBoard from './components/kanban/KanbanBoard'
import MyWeek from './components/myweek/MyWeek'
import ProjectsView from './components/projects/ProjectsView'
import TeamView from './components/team/TeamView'
import { CloudOff, Loader2 } from 'lucide-react'

/** Estado de interfaz del módulo: semana elegida e integrante que se mira en "Mi Semana". */
const WorkloadUI = createContext(null)
const useWorkloadUI = () => useContext(WorkloadUI)

function Provider({ children }) {
  const [week, setWeek] = useState(currentWeekISO)
  const [picked, setPicked] = usePersistentState('suite:workload-member', null)
  const value = useMemo(() => ({ week, setWeek, picked, setPicked }), [week, picked, setPicked])
  return (
    <StoreProvider>
      <WorkloadUI.Provider value={value}>{children}</WorkloadUI.Provider>
    </StoreProvider>
  )
}

/** Mientras carga (o si falla) la base, las vistas muestran un aviso. */
function Ready({ children }) {
  const { state, sync } = useStore()
  if (!state.loading) return children
  const failed = sync.phase === 'load-error'
  return (
    <div className="card mx-auto flex max-w-sm flex-col items-center gap-3 p-8 text-center">
      {failed ? <CloudOff className="h-8 w-8 text-red-500" /> : <Loader2 className="h-8 w-8 animate-spin text-blue-600" />}
      <p className="text-sm text-slate-700">{failed ? 'No se pudieron cargar los datos del equipo' : 'Cargando datos del equipo…'}</p>
      {failed && (
        <>
          <p className="mono break-words text-xs text-slate-600">{sync.error}</p>
          <button className="btn-primary" onClick={sync.retry}>Reintentar</button>
        </>
      )}
    </div>
  )
}

function Toolbar() {
  const { week, setWeek } = useWorkloadUI()
  return (
    <>
      <SyncPill />
      <WeekPicker week={week} onChange={setWeek} />
    </>
  )
}

const go = (navigate) => (viewId) => navigate('workload', viewId)

function DashboardView() {
  const { navigate } = useSuite()
  const { week, setPicked } = useWorkloadUI()
  const openMember = (id) => {
    setPicked(id)
    navigate('workload', 'myweek')
  }
  return <Ready><Dashboard week={week} onOpenMember={openMember} onNavigate={go(navigate)} /></Ready>
}

function KanbanView() {
  return <Ready><KanbanBoard week={useWorkloadUI().week} /></Ready>
}

function MyWeekView() {
  const { navigate, can } = useSuite()
  const { week, picked, setPicked } = useWorkloadUI()
  // El consultor ve y carga su semana; el líder puede mirar la de cualquiera.
  const memberId = can.isLead ? (picked ?? can.memberId) : can.memberId
  return (
    <Ready>
      <MyWeek
        week={week}
        memberId={memberId}
        onlyMemberId={can.isLead ? null : can.memberId}
        onMemberChange={setPicked}
        onNavigate={go(navigate)}
      />
    </Ready>
  )
}

function ProjectsViewWrap() {
  return <Ready><ProjectsView week={useWorkloadUI().week} /></Ready>
}

function TeamViewWrap() {
  return <Ready><TeamView week={useWorkloadUI().week} /></Ready>
}

const COMPONENTS = {
  dashboard: DashboardView,
  kanban: KanbanView,
  myweek: MyWeekView,
  projects: ProjectsViewWrap,
  team: TeamViewWrap,
}

function SidebarStatus() {
  return <SyncCard />
}

/** Manifiesto del módulo (ver docs/MODULOS.md). */
export const workloadModule = {
  id: 'workload',
  label: 'Carga de trabajo',
  icon: SquareKanban,
  description: 'Cargabilidad semanal, tablero de interfaces SAP, bloqueos y equipo.',
  Provider,
  Toolbar,
  SidebarStatus,
  defaultView: (can) => (can.isLead ? 'dashboard' : 'myweek'),
  views: NAV_ITEMS.map((v) => ({ ...v, component: COMPONENTS[v.id] })),
}

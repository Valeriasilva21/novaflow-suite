import { BarChart3, Clock3, Timer } from 'lucide-react'
import { TimetrackProvider } from './state'
import RegistroView from './RegistroView'
import ReportesView from './ReportesView'

/** Manifiesto del módulo (ver docs/MODULOS.md). */
export const timetrackModule = {
  id: 'timetrack',
  label: 'Registro de horas',
  icon: Timer,
  description: 'Temporizador, horas reales frente a lo planificado y reportes.',
  Provider: TimetrackProvider,
  views: [
    { id: 'registro', label: 'Registro', title: 'Registro de horas', subtitle: 'Cronometra tu trabajo sobre las interfaces planificadas', icon: Clock3, component: RegistroView },
    { id: 'reportes', label: 'Reportes', title: 'Reportes', subtitle: 'Planificado frente a real, por interfaz, proyecto, persona o ticket', icon: BarChart3, component: ReportesView },
  ],
}

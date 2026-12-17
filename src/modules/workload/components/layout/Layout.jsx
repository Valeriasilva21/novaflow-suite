import { CalendarCheck, ChevronLeft, ChevronRight, LayoutDashboard, SquareKanban, Users, FolderKanban } from 'lucide-react'
import { addWeeks, currentWeekISO, formatWeekRange, isoWeekNumber } from '../../lib/date'

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', title: 'Dashboard', subtitle: 'Capacidad, avance y bloqueos del equipo de Integraciones', icon: LayoutDashboard },
  { id: 'kanban', label: 'Tablero', title: 'Integraciones', subtitle: 'Ciclo de vida SAP: del backlog a producción', icon: SquareKanban },
  { id: 'myweek', label: 'Mi Semana', title: 'Mi Semana', subtitle: 'Registra tu carga en menos de 2 minutos', icon: CalendarCheck },
  { id: 'projects', label: 'Proyectos', title: 'Proyectos', subtitle: 'Proyectos y clientes que agrupan las interfaces', icon: FolderKanban },
  { id: 'team', label: 'Equipo', title: 'Equipo', subtitle: 'Integrantes, roles y capacidad semanal', icon: Users },
]

export function WeekPicker({ week, onChange }) {
  const current = currentWeekISO()
  const isCurrent = week === current
  return (
    <div className="flex items-center gap-0.5 rounded-full border border-edge/80 bg-white/55 p-1 shadow-sm shadow-slate-900/[0.04] backdrop-blur-xl">
      <button
        onClick={() => onChange(addWeeks(week, -1))}
        className="flex h-7 w-7 items-center justify-center rounded-full text-slate-600 transition hover:bg-surface hover:shadow-sm"
        aria-label="Semana anterior"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <div className="min-w-[150px] rounded-full bg-surface px-3 py-1 text-center leading-tight shadow-sm">
        <p className="text-xs font-semibold text-slate-900">
          Semana {isoWeekNumber(week)}
          {isCurrent && <span className="ml-1 font-medium text-blue-600">· actual</span>}
        </p>
        <p className="text-[11px] text-slate-600">{formatWeekRange(week)}</p>
      </div>
      <button
        onClick={() => onChange(addWeeks(week, 1))}
        className="flex h-7 w-7 items-center justify-center rounded-full text-slate-600 transition hover:bg-surface hover:shadow-sm"
        aria-label="Semana siguiente"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
      {!isCurrent && (
        <button onClick={() => onChange(current)} className="rounded-full px-2.5 py-1 text-xs font-semibold text-blue-600 hover:bg-surface">
          Hoy
        </button>
      )}
    </div>
  )
}


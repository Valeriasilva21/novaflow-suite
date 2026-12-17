import { useCallback, useMemo, useState } from 'react'
import { KeyRound, Pencil, Trash2, UserPlus, Users } from 'lucide-react'
import { useSuite } from '../../../../core/SuiteContext'
import { ROLES } from '../../../../core/permissions'
import { LevelBadge } from '../ui/Badges'
import { useStore } from '../../store/useStore'
import { memberLoad } from '../../lib/selectors'
import { Avatar, CapacityBar, SectionCard, Toast, Toggle } from '../ui/Primitives'
import MemberFormModal from './MemberFormModal'

function MemberRow({ member, week, onEdit, onToast }) {
  const { state, actions } = useStore()
  const { can } = useSuite()
  const active = member.active !== false
  const load = memberLoad(state, member, week)
  const owned = state.integrations.filter((i) => i.ownerId === member.id).length
  const loggedWeeks = new Set(state.allocations.filter((a) => a.memberId === member.id).map((a) => a.weekStart)).size

  const remove = () => {
    const detail =
      owned || loggedWeeks
        ? `\n\nSe borrarán sus horas registradas (${loggedWeeks} semana(s)) y sus ${owned} interfaz(es) quedarán “Sin asignar”.\nSi solo dejó el equipo, mejor desactívalo para conservar el historial.`
        : ''
    if (window.confirm(`¿Eliminar a ${member.name}?${detail}`)) {
      actions.deleteMember(member.id)
      onToast(`${member.name} fue eliminado`)
    }
  }

  return (
    <li className={`flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center ${active ? '' : 'bg-slate-500/[0.04]'}`}>
      <div className={`flex min-w-0 flex-1 items-center gap-3 ${active ? '' : 'opacity-60'}`}>
        <Avatar member={member} size="lg" />
        <div className={`min-w-0 ${can.manageTeam ? 'cursor-pointer' : ''}`} onClick={() => can.manageTeam && onEdit(member)} title={can.manageTeam ? 'Editar integrante' : undefined}>
          <p className="flex items-center gap-2 truncate font-semibold text-slate-900">
            {member.name}
            {!active && <span className="badge bg-slate-100 text-slate-600 ring-slate-300">Inactivo</span>}
            {member.accessRole === 'lead' && <span className="badge bg-blue-500/10 text-blue-700 ring-blue-500/30">{ROLES.lead.label}</span>}
            {member.userId
              ? <span className="badge bg-emerald-500/10 text-emerald-700 ring-emerald-500/30" title="Tiene cuenta para entrar"><KeyRound className="h-3 w-3" /> Con acceso</span>
              : member.email && <span className="badge bg-amber-500/10 text-amber-700 ring-amber-500/30" title={`Entrará con ${member.email}`}>Acceso pendiente</span>}
          </p>
          <p className="flex min-w-0 items-center gap-2 text-sm text-slate-600">
            <span className="truncate">{member.role || 'Sin rol definido'}</span>
            <LevelBadge level={member.level} />
          </p>
        </div>
      </div>

      <div className={`grid grid-cols-3 gap-4 text-xs sm:w-[340px] sm:shrink-0 ${active ? '' : 'opacity-60'}`}>
        <div>
          <p className="text-slate-500">Capacidad</p>
          <p className="mono mt-0.5 text-sm font-semibold text-slate-900">{member.capacity} h</p>
        </div>
        <div>
          <p className="text-slate-500">Esta semana</p>
          {active ? (
            <>
              <p className="mono mt-0.5 text-sm font-semibold text-slate-900">
                {load.hours}
                <span className="font-normal text-slate-500">/{member.capacity} h</span>
              </p>
              <CapacityBar pct={load.pct} status={load.status} className="mt-1 h-1.5" />
            </>
          ) : (
            <p className="mt-0.5 text-sm text-slate-500">—</p>
          )}
        </div>
        <div>
          <p className="text-slate-500">Responsable de</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">
            <span className="mono">{owned}</span> <span className="font-normal text-slate-600">interfaces</span>
          </p>
        </div>
      </div>

      {can.manageTeam && <div className="flex items-center justify-between gap-2 sm:justify-end">
        <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
          <Toggle
            checked={active}
            onChange={(v) => {
              actions.updateMember(member.id, { active: v })
              onToast(v ? `${member.name} vuelve a estar activo` : `${member.name} quedó inactivo`)
            }}
            label={`${member.name} activo`}
          />
          <span className="w-12">{active ? 'Activo' : 'Inactivo'}</span>
        </label>
        <div className="flex">
          <button
            onClick={() => onEdit(member)}
            className="btn-secondary px-3 py-1.5 text-xs"
            aria-label={`Editar ${member.name}`}
            title="Editar nombre, rol, nivel, capacidad y color"
          >
            <Pencil className="h-3.5 w-3.5" /> Editar
          </button>
          <button
            onClick={remove}
            className="btn-ghost p-2 hover:bg-rose-500/15 hover:text-red-600"
            aria-label={`Eliminar ${member.name}`}
            title="Eliminar"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>}
    </li>
  )
}

export default function TeamView({ week }) {
  const { state } = useStore()
  const { can } = useSuite()
  const [modal, setModal] = useState(null) // { member } para editar · {} para crear
  const [toast, setToast] = useState(null)
  const clearToast = useCallback(() => setToast(null), [])

  const members = useMemo(
    () => [...state.members].sort((a, b) => (a.active === false) - (b.active === false) || a.name.localeCompare(b.name)),
    [state.members],
  )
  const activeMembers = members.filter((m) => m.active !== false)
  const totalCapacity = activeMembers.reduce((s, m) => s + Number(m.capacity || 0), 0)

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <SectionCard
        icon={Users}
        title="Integrantes"
        subtitle={
          <>
            <span className="mono-sm">{activeMembers.length}</span> activos · capacidad total{' '}
            <span className="mono-sm">{totalCapacity} h</span>/semana
          </>
        }
        actions={
          can.manageTeam && <button className="btn-primary" onClick={() => setModal({})}>
            <UserPlus className="h-4 w-4" /> Agregar integrante
          </button>
        }
      >
        {members.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <Users className="h-10 w-10 text-slate-300" />
            <p className="font-semibold text-slate-800">Aún no hay integrantes</p>
            <p className="max-w-sm text-sm text-slate-600">Agrega a las personas del área de Integraciones para que puedan registrar su semana.</p>
            {can.manageTeam && <button className="btn-primary mt-2" onClick={() => setModal({})}>
              <UserPlus className="h-4 w-4" /> Agregar el primero
            </button>}
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-slate-200/70 border-t border-slate-200/80">
            {members.map((m) => (
              <MemberRow key={m.id} member={m} week={week} onEdit={(member) => setModal({ member })} onToast={setToast} />
            ))}
          </ul>
        )}
      </SectionCard>

      {can.manageTeam && (
        <section className="card p-5 text-sm text-slate-600">
          <h2 className="text-[17px] text-slate-900">Acceso al sistema</h2>
          <p className="mt-1">
            Para dar acceso a alguien: crea su usuario en Supabase (Authentication → Users → Add user) y escribe ese mismo
            correo en su ficha. La primera vez que entre quedará vinculado a su integrante.
          </p>
          <p className="mt-2">
            <b>{ROLES.lead.label}:</b> {ROLES.lead.description} <b>{ROLES.consultant.label}:</b> {ROLES.consultant.description}
          </p>
        </section>
      )}

      <MemberFormModal open={Boolean(modal)} onClose={() => setModal(null)} member={modal?.member} onSaved={setToast} />
      <Toast message={toast} onDone={clearToast} />
    </div>
  )
}

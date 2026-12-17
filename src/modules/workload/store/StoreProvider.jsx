import { useMemo, useReducer, useRef } from 'react'
import { StoreContext } from './context'
import { todayISO } from '../lib/date'
import { MEMBER_COLOR_KEYS, PROJECT_COLOR_KEYS } from '../lib/constants'
import { supabase } from '../services/supabaseClient'
import { useRemoteSync } from './useRemoteSync'
import { useSuite } from '../../../core/SuiteContext'
import { useToast } from '../../../core/toast'

const uid = (prefix) =>
  `${prefix}_${(globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 10)}`
const now = () => new Date().toISOString()

/** Reglas de negocio aplicadas a cada escritura de una integración. */
function normalizeIntegration(i) {
  const progress = Math.max(0, Math.min(100, Math.round(Number(i.progress) || 0)))
  if (!i.blocked) return { ...i, progress, blocked: false, blockReason: '', blockedSince: null }
  return { ...i, progress, blockedSince: i.blockedSince ?? todayISO() }
}

function reducer(state, action) {
  switch (action.type) {
    case 'RESET':
      return action.state
    case 'LOADED':
      return { ...state, ...action.data, loading: false }
    case 'REMOTE_UPSERT': {
      const list = state[action.key]
      const exists = list.some((x) => x.id === action.item.id)
      return {
        ...state,
        [action.key]: exists ? list.map((x) => (x.id === action.item.id ? action.item : x)) : [...list, action.item],
      }
    }
    case 'REMOTE_DELETE':
      return { ...state, [action.key]: state[action.key].filter((x) => x.id !== action.id) }
    case 'ADD_PROJECT':
      return { ...state, projects: [...state.projects, action.project] }
    case 'UPDATE_PROJECT':
      return { ...state, projects: state.projects.map((p) => (p.id === action.id ? { ...p, ...action.changes } : p)) }
    case 'DELETE_PROJECT': {
      // Se eliminan también sus interfaces y las horas registradas en ellas
      const removed = new Set(state.integrations.filter((i) => i.projectId === action.id).map((i) => i.id))
      return {
        ...state,
        projects: state.projects.filter((p) => p.id !== action.id),
        integrations: state.integrations.filter((i) => !removed.has(i.id)),
        allocations: state.allocations.filter((a) => !removed.has(a.integrationId)),
        comments: state.comments.filter((c) => !removed.has(c.integrationId)),
      }
    }
    case 'ADD_INTEGRATION':
      return { ...state, integrations: [...state.integrations, normalizeIntegration(action.integration)] }
    case 'UPDATE_INTEGRATION':
      return {
        ...state,
        integrations: state.integrations.map((i) =>
          i.id === action.id ? normalizeIntegration({ ...i, ...action.changes, updatedAt: now() }) : i,
        ),
      }
    case 'DELETE_INTEGRATION':
      return {
        ...state,
        integrations: state.integrations.filter((i) => i.id !== action.id),
        allocations: state.allocations.filter((a) => a.integrationId !== action.id),
        comments: state.comments.filter((c) => c.integrationId !== action.id),
      }
    case 'ADD_ALLOCATIONS':
      return { ...state, allocations: [...state.allocations, ...action.allocations] }
    case 'UPDATE_ALLOCATION':
      return {
        ...state,
        allocations: state.allocations.map((a) => (a.id === action.id ? { ...a, ...action.changes } : a)),
      }
    case 'DELETE_ALLOCATION':
      return { ...state, allocations: state.allocations.filter((a) => a.id !== action.id) }
    case 'ADD_MEMBER':
      return { ...state, members: [...state.members, action.member] }
    case 'UPDATE_MEMBER':
      return { ...state, members: state.members.map((m) => (m.id === action.id ? { ...m, ...action.changes } : m)) }
    case 'DELETE_MEMBER':
      // Se borran sus horas registradas y sus interfaces quedan "Sin asignar"
      return {
        ...state,
        members: state.members.filter((m) => m.id !== action.id),
        allocations: state.allocations.filter((a) => a.memberId !== action.id),
        integrations: state.integrations.map((i) => (i.ownerId === action.id ? { ...i, ownerId: '' } : i)),
        comments: state.comments.map((c) => (c.memberId === action.id ? { ...c, memberId: '' } : c)),
      }
    case 'ADD_COMMENT':
      return { ...state, comments: [...state.comments, action.comment] }
    case 'DELETE_COMMENT':
      return { ...state, comments: state.comments.filter((c) => c.id !== action.id) }
    case 'CLEAR_WORK':
      // Empezar desde cero: conserva el equipo, borra proyectos, interfaces y horas
      return { ...state, projects: [], integrations: [], allocations: [], comments: [] }
    default:
      return state
  }
}

// Los datos vienen de la base compartida (ver useRemoteSync).
const init = () => ({ members: [], projects: [], integrations: [], allocations: [], comments: [], loading: true })

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, init)
  const stateRef = useRef(state)
  stateRef.current = state
  const sync = useRemoteSync(state, dispatch)

  // Permisos: lo mismo que exige la base (RLS). Se comprueba antes de cambiar
  // nada para no dejar cambios locales que la base rechazaría.
  const { can } = useSuite()
  const toast = useToast()
  const canRef = useRef(can)
  canRef.current = can
  const deny = (msg) => {
    toast(msg, 'error')
    return null
  }
  const canEditIntegration = (id) => {
    const c = canRef.current
    const i = stateRef.current.integrations.find((x) => x.id === id)
    return c.editIntegration(i, stateRef.current.allocations)
  }
  const allocationOwner = (id) => stateRef.current.allocations.find((a) => a.id === id)?.memberId

  const actions = useMemo(
    () => ({
      addProject({ name, code, color }) {
        if (!canRef.current.manageProjects) return deny('Solo el líder puede crear proyectos')
        const { projects } = stateRef.current
        const project = {
          id: uid('p'),
          name,
          code:
            code ||
            name
              .split(/\s+/)
              .map((w) => w[0])
              .join('')
              .slice(0, 4)
              .toUpperCase(),
          color: color || PROJECT_COLOR_KEYS[projects.length % PROJECT_COLOR_KEYS.length],
        }
        dispatch({ type: 'ADD_PROJECT', project })
        return project
      },
      updateProject: (id, changes) =>
        canRef.current.manageProjects ? dispatch({ type: 'UPDATE_PROJECT', id, changes }) : deny('Solo el líder puede editar proyectos'),
      deleteProject: (id) =>
        canRef.current.manageProjects ? dispatch({ type: 'DELETE_PROJECT', id }) : deny('Solo el líder puede eliminar proyectos'),
      addIntegration(data) {
        const c = canRef.current
        if (!c.isLead) data = { ...data, ownerId: c.memberId } // el consultor crea interfaces a su nombre
        const integration = {
          id: uid('i'),
          systems: '',
          progress: 0,
          dueDate: null,
          blocked: false,
          blockReason: '',
          blockedSince: null,
          ...data,
          createdAt: now(),
          updatedAt: now(),
        }
        dispatch({ type: 'ADD_INTEGRATION', integration })
        return integration
      },
      updateIntegration: (id, changes) =>
        canEditIntegration(id) ? dispatch({ type: 'UPDATE_INTEGRATION', id, changes }) : deny('Solo puedes editar las interfaces en las que trabajas'),
      moveStage: (id, stage) =>
        canEditIntegration(id) ? dispatch({ type: 'UPDATE_INTEGRATION', id, changes: { stage } }) : deny('Solo puedes mover las interfaces en las que trabajas'),
      deleteIntegration: (id) =>
        canRef.current.deleteIntegrations ? dispatch({ type: 'DELETE_INTEGRATION', id }) : deny('Solo el líder puede eliminar interfaces'),
      addAllocation(data) {
        if (!canRef.current.editAllocationsOf(data.memberId)) return deny('Solo puedes cargar tus propias horas')
        const allocation = { id: uid('a'), ...data, hours: Number(data.hours) || 0, createdAt: now() }
        dispatch({ type: 'ADD_ALLOCATIONS', allocations: [allocation] })
        return allocation
      },
      cloneAllocations(list, toWeek) {
        if (list.some((a) => !canRef.current.editAllocationsOf(a.memberId))) return deny('Solo puedes cargar tus propias horas') ?? 0
        const allocations = list.map((a) => ({
          id: uid('a'),
          memberId: a.memberId,
          integrationId: a.integrationId,
          weekStart: toWeek,
          hours: a.hours,
          createdAt: now(),
        }))
        dispatch({ type: 'ADD_ALLOCATIONS', allocations })
        return allocations.length
      },
      updateAllocation: (id, changes) =>
        canRef.current.editAllocationsOf(allocationOwner(id)) ? dispatch({ type: 'UPDATE_ALLOCATION', id, changes }) : deny('Solo puedes cambiar tus propias horas'),
      deleteAllocation: (id) =>
        canRef.current.editAllocationsOf(allocationOwner(id)) ? dispatch({ type: 'DELETE_ALLOCATION', id }) : deny('Solo puedes cambiar tus propias horas'),
      addMember(data) {
        if (!canRef.current.manageTeam) return deny('Solo el líder puede gestionar el equipo')
        const { members } = stateRef.current
        const used = new Set(members.map((m) => m.color))
        const color = data.color || MEMBER_COLOR_KEYS.find((c) => !used.has(c)) || MEMBER_COLOR_KEYS[members.length % MEMBER_COLOR_KEYS.length]
        const member = { id: uid('m'), active: true, capacity: 40, role: '', ...data, color, createdAt: now() }
        dispatch({ type: 'ADD_MEMBER', member })
        return member
      },
      addComment({ integrationId, body }) {
        // Siempre firma la persona que tiene la sesión
        const comment = { id: uid('c'), integrationId, memberId: canRef.current.memberId || '', body: body.trim(), createdAt: now() }
        dispatch({ type: 'ADD_COMMENT', comment })
        return comment
      },
      deleteComment: (id) => {
        const c = canRef.current
        const mine = stateRef.current.comments.find((x) => x.id === id)?.memberId === c.memberId
        return c.isLead || mine ? dispatch({ type: 'DELETE_COMMENT', id }) : deny('Solo puedes borrar tus comentarios')
      },
      updateMember: (id, changes) =>
        canRef.current.manageTeam ? dispatch({ type: 'UPDATE_MEMBER', id, changes }) : deny('Solo el líder puede gestionar el equipo'),
      deleteMember: (id) =>
        canRef.current.manageTeam ? dispatch({ type: 'DELETE_MEMBER', id }) : deny('Solo el líder puede gestionar el equipo'),
      /** Quita el vínculo con la cuenta de Supabase (la persona deja de poder entrar). */
      async unlinkAccount(id) {
        if (!canRef.current.manageTeam) return deny('Solo el líder puede gestionar el acceso')
        const { error } = await supabase.from('members').update({ user_id: null }).eq('id', id)
        if (error) return deny(error.message)
        dispatch({ type: 'UPDATE_MEMBER', id, changes: { userId: null } })
        toast('Acceso quitado')
      },
    }),
    [],
  )

  const value = useMemo(() => ({ state, actions, sync }), [state, actions, sync])
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

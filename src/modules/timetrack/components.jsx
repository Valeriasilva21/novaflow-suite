import { useEffect, useMemo, useRef, useState } from 'react'
import { Link2, ListChecks, Ticket, Trash2, X } from 'lucide-react'
import { Field, Modal, Toggle } from '../../core/ui/Primitives'
import { useTimetrack } from './state'
import { KINDS, dayKey, fmtDay, fmtHM, fmtTime, projectColor, toLocalInput } from './lib'
import RepeatFields from './RepeatFields'
import { seconds as entrySeconds } from './api'

/** "i:<interfaz>" o "p:<proyecto>" → { integration_id, project_id } */
export function parseWork(value, index) {
  if (!value || !index) return { project_id: null, integration_id: null }
  const [kind, id] = [value.slice(0, 1), value.slice(2)]
  if (kind === 'i') return { integration_id: id, project_id: index.integrations[id]?.project_id ?? null }
  return { integration_id: null, project_id: id }
}
export const workValue = (e) => (e?.integration_id ? `i:${e.integration_id}` : e?.project_id ? `p:${e.project_id}` : '')

/**
 * Selector de trabajo: las interfaces de Carga de trabajo agrupadas por proyecto
 * (primero las que tienes planificadas esta semana) o el proyecto en general.
 */
export function WorkSelect({ value, onChange, planned = [], id, disabled, required = true }) {
  const { catalog, index } = useTimetrack()
  const groups = useMemo(() => {
    if (!catalog) return []
    return catalog.projects.map((p) => ({
      project: p,
      integrations: catalog.integrations.filter((i) => i.project_id === p.id && !isDone(i)),
    }))
  }, [catalog])
  const plannedSet = new Set(planned)
  return (
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled || !catalog} required={required}>
      <option value="">{catalog ? '¿En qué trabajas?' : 'Cargando…'}</option>
      {planned.length > 0 && index && (
        <optgroup label="Planificado para ti esta semana">
          {planned.map((iid) => index.integrations[iid] && (
            <option key={`pl-${iid}`} value={`i:${iid}`}>
              {index.integrations[iid].name} · {index.projects[index.integrations[iid].project_id]?.name}
            </option>
          ))}
        </optgroup>
      )}
      {groups.map(({ project, integrations }) => (
        <optgroup key={project.id} label={`${project.code ? `${project.code} · ` : ''}${project.name}`}>
          <option value={`p:${project.id}`}>{project.name} (general)</option>
          {integrations.filter((i) => !plannedSet.has(i.id)).map((i) => (
            <option key={i.id} value={`i:${i.id}`}>{i.name}</option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}

const isDone = (i) => i.stage === 'deploy' && i.progress >= 100

/**
 * Proyecto y tarea en dos pasos, para horas ya trabajadas: incluye también las
 * tareas terminadas. Usa el mismo valor que WorkSelect ("i:<id>" / "p:<id>").
 */
export function ProjectTaskFields({ value, onChange }) {
  const { catalog, index } = useTimetrack()
  const { project_id: projectId } = parseWork(value, index)
  const tasks = (catalog?.integrations ?? []).filter((i) => i.project_id === projectId)
  const open = tasks.filter((i) => !isDone(i))
  const done = tasks.filter(isDone)
  const option = (i) => <option key={i.id} value={`i:${i.id}`}>{i.name}</option>
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Proyecto">
        <select className="input" required disabled={!catalog} value={projectId ?? ''} onChange={(e) => onChange(e.target.value ? `p:${e.target.value}` : '')}>
          <option value="">{catalog ? 'Elige un proyecto' : 'Cargando…'}</option>
          {catalog?.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      <Field label="Tarea">
        <select className="input" disabled={!tasks.length} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value={projectId ? `p:${projectId}` : ''}>
            {!projectId ? 'Elige antes el proyecto' : tasks.length ? 'Sin tarea (general)' : 'Este proyecto no tiene tareas'}
          </option>
          {open.length > 0 && <optgroup label="En curso">{open.map(option)}</optgroup>}
          {done.length > 0 && <optgroup label="Terminadas">{done.map(option)}</optgroup>}
        </select>
      </Field>
    </div>
  )
}

export function WorkLabel({ entry, compact = false }) {
  const { index } = useTimetrack()
  if (!index) return null
  const p = index.projects[entry.project_id]
  const i = entry.integration_id ? index.integrations[entry.integration_id] : null
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-sm">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: projectColor(p?.color) }} aria-hidden="true" />
      <span className="truncate text-slate-700">
        {i ? <><b className="font-semibold text-slate-900">{i.name}</b>{!compact && <span className="text-slate-500"> · {p?.name}</span>}</> : <b className="font-semibold text-slate-900">{p?.name ?? 'Proyecto eliminado'}</b>}
      </span>
    </span>
  )
}

const REF_ICON = { ticket: Ticket, task: ListChecks, other: Link2 }
export function RefChip({ r, onRemove }) {
  const Icon = REF_ICON[r.kind] ?? Link2
  const body = (
    <>
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span className="sr-only">{KINDS[r.kind]} </span>
      <span className="font-semibold">{r.provider}</span>
      <span className="mono-sm">{r.external_id}</span>
      {r.title && <span className="max-w-[12rem] truncate font-normal">· {r.title}</span>}
    </>
  )
  const cls = `inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] ${
    r.kind === 'ticket' ? 'bg-amber-500/10 text-amber-800' : r.kind === 'task' ? 'bg-blue-500/10 text-blue-800' : 'bg-slate-500/10 text-slate-700'
  }`
  return (
    <span className={cls}>
      {r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">{body}</a> : body}
      {onRemove && (
        <button type="button" onClick={onRemove} className="ml-0.5 rounded-full p-0.5 hover:bg-black/10" aria-label={`Quitar vínculo ${r.provider} ${r.external_id}`}>
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  )
}

const PROVIDERS = ['tiquera', 'gestor', 'jira', 'servicenow', 'solman']
export const emptyRef = { provider: 'tiquera', kind: 'ticket', external_id: '', title: '', url: '' }

/** Vínculo opcional con un ticket o tarea de otro sistema (tiquera, gestor de tareas…). */
export function RefFields({ value, onChange, idPrefix = 'ref' }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value })
  return (
    <fieldset className="grid gap-2 sm:grid-cols-[120px_120px_1fr_1.4fr]">
      <legend className="label">Ticket o tarea de otro sistema (opcional)</legend>
      <label className="sr-only" htmlFor={`${idPrefix}-kind`}>Tipo</label>
      <select id={`${idPrefix}-kind`} className="input" value={value.kind} onChange={set('kind')}>
        {Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <label className="sr-only" htmlFor={`${idPrefix}-provider`}>Sistema</label>
      <input id={`${idPrefix}-provider`} className="input" list="tt-providers" placeholder="Sistema" value={value.provider} onChange={set('provider')} pattern="[a-zA-Z0-9][a-zA-Z0-9_\-]{0,49}" />
      <datalist id="tt-providers">{PROVIDERS.map((p) => <option key={p} value={p} />)}</datalist>
      <label className="sr-only" htmlFor={`${idPrefix}-id`}>ID</label>
      <input id={`${idPrefix}-id`} className="input mono" placeholder="ID (ej. INC-1234)" value={value.external_id} onChange={set('external_id')} maxLength={200} required={Boolean(value.title.trim())} />
      <label className="sr-only" htmlFor={`${idPrefix}-title`}>Título</label>
      <input id={`${idPrefix}-title`} className="input" placeholder="Título (opcional)" value={value.title} onChange={set('title')} maxLength={500} />
    </fieldset>
  )
}

/** Alta o edición de un registro (para horas que no se cronometraron). */
export function EntryModal({ open, entry, defaults, onClose }) {
  const { api, run, index } = useTimetrack()
  const isEdit = Boolean(entry)
  const [form, setForm] = useState(null)
  const [ref, setRef] = useState(emptyRef)
  const [repeat, setRepeat] = useState(null) // horario repetido, o null si es un solo registro
  const [plan, setPlan] = useState(null) // bloques que creará el horario repetido
  const [problem, setProblem] = useState(null)
  const [saving, setSaving] = useState(false)
  const busy = useRef(false) // bloquea el doble clic antes de que se repinte el botón

  useEffect(() => {
    if (!open) return
    setRepeat(null)
    setPlan(null)
    setProblem(null)
    setSaving(false)
    const now = new Date()
    const start = entry ? new Date(entry.started_at) : new Date(now.getTime() - 3600_000)
    setForm({
      work: entry ? workValue(entry) : defaults?.work ?? '',
      description: entry?.description ?? '',
      billable: entry?.billable ?? true,
      started: toLocalInput(start),
      ended: entry?.ended_at ? toLocalInput(entry.ended_at) : entry ? '' : toLocalInput(now),
    })
    setRef(emptyRef)
  }, [open, entry, defaults])

  if (!open || !form) return null
  const set = (k) => (v) => {
    setProblem(null)
    setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }))
  }
  const running = isEdit && !entry.ended_at
  const startMs = new Date(form.started).getTime()
  const endMs = form.ended ? new Date(form.ended).getTime() : null
  const badRange = Number.isNaN(startMs) || (!running && (!endMs || endMs <= startMs))
  const invalid = !form.work || (repeat ? !plan : badRange)
  const dur = !repeat && !badRange && endMs ? Math.round((endMs - startMs) / 1000) : null

  const submit = async (e) => {
    e.preventDefault()
    if (invalid || busy.current) return
    busy.current = true
    setSaving(true)
    setProblem(null)
    try {
      await save()
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const startRepeat = () => {
    setProblem(null)
    const [d1, t1] = form.started.split('T')
    const [d2, t2] = (form.ended || form.started).split('T')
    const ordered = t1 && t2 && t1 < t2
    setRepeat({
      from: d1, to: d2, start: ordered ? t1.slice(0, 5) : '08:00', end: ordered ? t2.slice(0, 5) : '18:00',
      hasBreak: false, breakStart: '12:00', breakEnd: '13:00', weekends: false, byDay: {},
    })
  }

  const save = async () => {
    const work = parseWork(form.work, index)
    const fields = {
      ...work,
      description: form.description.trim() || null,
      billable: form.billable,
      // Al repetir, el horario de cada registro lo pone el plan.
      ...(repeat ? {} : { started_at: new Date(startMs).toISOString() }),
      ...(repeat || running ? {} : { ended_at: new Date(endMs).toISOString() }),
    }
    const newRef = ref.external_id.trim() ? ref : null
    try {
      if (!repeat) {
        // Se comprueba antes de guardar para poder decir con qué registro choca.
        const clash = (await api.overlapping(startMs, endMs ?? Date.now())).find((x) => x.id !== entry?.id)
        if (clash) {
          const where = (clash.integration_id && index?.integrations[clash.integration_id]?.name) || index?.projects[clash.project_id]?.name
          const what = [where, clash.description].filter(Boolean).join(' · ')
          setProblem(`Se cruza con otro registro tuyo: ${what}. ${fmtDay(dayKey(clash.started_at))}, de ${fmtTime(clash.started_at)} a ${clash.ended_at ? fmtTime(clash.ended_at) : 'ahora (en marcha)'}.`)
          return
        }
      }
      if (repeat) {
        await run((a) => a.createMany(fields, plan, newRef ? [newRef] : []), plan.length === 1 ? 'Registro guardado' : `${plan.length} registros guardados`)
      } else if (isEdit) {
        await run(async (api) => {
          await api.update(entry.id, fields)
          if (newRef) await api.addRef(entry.id, newRef)
        }, 'Registro actualizado')
      } else {
        await run((api) => api.createManual(fields, newRef ? [newRef] : []), 'Registro guardado')
      }
      onClose()
    } catch (err) {
      setProblem(err.message)
    }
  }

  const remove = async () => {
    if (!window.confirm('¿Eliminar este registro? No se puede deshacer.')) return
    try {
      await run((api) => api.remove(entry.id), 'Registro eliminado')
      onClose()
    } catch {
      /* avisado */
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Editar registro' : 'Registro manual'}
      subtitle={dur ? `Duración: ${fmtHM(dur)}` : running ? 'Temporizador en marcha' : 'Horas que no cronometraste'}
      footer={
        <>
          {isEdit ? (
            <button type="button" className="btn-ghost text-red-600 hover:bg-rose-500/10" onClick={remove}>
              <Trash2 className="h-4 w-4" /> Eliminar
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" form="tt-entry" className="btn-primary" disabled={invalid || saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </>
      }
    >
      <form id="tt-entry" onSubmit={submit} className="space-y-4">
        <ProjectTaskFields value={form.work} onChange={set('work')} />
        <Field label="Descripción">
          <input className="input" value={form.description} onChange={set('description')} maxLength={2000} placeholder="¿Qué hiciste?" />
        </Field>
        {!isEdit && (
          <label className="flex items-center gap-3 text-sm text-slate-700">
            <Toggle checked={Boolean(repeat)} onChange={(on) => (on ? startRepeat() : setRepeat(null))} label="Repetir en varios días" /> Repetir en varios días
          </label>
        )}
        {repeat ? <RepeatFields value={repeat} onChange={setRepeat} onPlan={setPlan} /> : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Inicio"><input type="datetime-local" className="input" required value={form.started} onChange={set('started')} /></Field>
          <Field label="Fin">
            <input type="datetime-local" className="input" required={!running} disabled={running} value={form.ended} onChange={set('ended')} />
          </Field>
        </div>
        )}
        {dur > 86_400 && (
          <p role="status" className="text-sm text-amber-700">
            Es un solo registro de {fmtHM(dur)} seguidas, con las noches incluidas.
            {!isEdit && <> <button type="button" className="font-semibold underline" onClick={startRepeat}>Repartir en varios días</button></>}
          </p>
        )}
        {problem && <p role="alert" className="text-sm text-red-700">{problem}</p>}
        <label className="flex items-center gap-3 text-sm text-slate-700">
          <Toggle checked={form.billable} onChange={set('billable')} label="Facturable" /> Facturable
        </label>
        {isEdit && entry.external_refs.length > 0 && (
          <div>
            <span className="label">Vínculos</span>
            <div className="flex flex-wrap gap-1.5">
              {entry.external_refs.map((r) => (
                <RefChip key={r.id} r={r} onRemove={() => run((api) => api.removeRef(r.id), 'Vínculo quitado').then(onClose, () => {})} />
              ))}
            </div>
          </div>
        )}
        <RefFields value={ref} onChange={setRef} idPrefix="m-ref" />
      </form>
    </Modal>
  )
}

/** Suma por día local de una lista de registros. */
export function totalsByDay(entries, now) {
  const map = new Map()
  for (const e of entries) map.set(dayKey(e.started_at), (map.get(dayKey(e.started_at)) ?? 0) + entrySeconds(e, now))
  return map
}

import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pencil, Play, Plus } from 'lucide-react'
import { useSuite } from '../../core/SuiteContext'
import { useTimetrack } from './state'
import { seconds } from './api'
import { RefChip, WorkLabel } from './components'
import { workdays } from './report'
import { PERIODS, addDays, dayKey, fmtDay, fmtHM, fmtTime, parseDay, shiftRange } from './lib'

/** Horas cargadas en cualquier periodo, agrupadas por día. El líder puede ver las de otra persona o todo el equipo. */
export default function HistoryPanel({ onAdd, onEdit, onContinue }) {
  const { can, session } = useSuite()
  const { api, catalog, index, now, version } = useTimetrack()
  const myId = session?.user?.id
  const [period, setPeriod] = useState('last14')
  const [range, setRange] = useState(() => PERIODS.last14.range().map(dayKey))
  const [who, setWho] = useState('me') // 'me' | 'team' | id de usuario
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState(null)

  const [from, to] = range
  const valid = Boolean(from && to && from <= to)
  const scope = can.seeTeamHours ? who : 'me'

  // Al cambiar de periodo o persona se vacía la lista: nunca se ven datos de otra consulta.
  useEffect(() => {
    setEntries(null)
  }, [from, to, scope])

  useEffect(() => {
    if (!valid) return undefined
    let alive = true
    api
      .entries({
        from: parseDay(from),
        to: addDays(parseDay(to), 1),
        mine: scope === 'me',
        userId: scope === 'me' || scope === 'team' ? null : scope,
      })
      .then((list) => {
        if (!alive) return
        setEntries(list)
        setError(null)
      })
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [api, version, from, to, valid, scope])

  const days = useMemo(() => {
    const map = new Map()
    for (const e of entries ?? []) {
      const k = dayKey(e.started_at)
      if (!map.has(k)) map.set(k, [])
      map.get(k).push(e)
    }
    return [...map.entries()]
  }, [entries])
  const sum = (list) => list.reduce((a, e) => a + seconds(e, now), 0)

  const pick = (key) => {
    setPeriod(key)
    setRange(PERIODS[key].range().map(dayKey))
  }
  const custom = (next) => {
    setPeriod(null)
    setRange(next)
  }
  const people = (catalog?.members ?? []).filter((m) => m.user_id && m.user_id !== myId)

  return (
    <section className="space-y-4" aria-label="Horas cargadas">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-slate-900">Horas cargadas</h2>
        <button className="btn-secondary" onClick={onAdd} disabled={!catalog}>
          <Plus className="h-4 w-4" /> Registro manual
        </button>
      </div>

      <div className="card space-y-3 p-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Periodo">
          {Object.entries(PERIODS).map(([k, p]) => (
            <button key={k} className={`${period === k ? 'btn-primary' : 'btn-secondary'} px-3 py-1.5 text-xs`} onClick={() => pick(k)} aria-pressed={period === k}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <button className="btn-secondary p-2.5" onClick={() => custom(shiftRange(range, -1))} disabled={!valid} aria-label="Periodo anterior" title="Periodo anterior">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <label>
            <span className="label">Desde</span>
            <input type="date" className="input" value={from} onChange={(e) => custom([e.target.value, to])} />
          </label>
          <label>
            <span className="label">Hasta</span>
            <input type="date" className="input" value={to} onChange={(e) => custom([from, e.target.value])} />
          </label>
          <button className="btn-secondary p-2.5" onClick={() => custom(shiftRange(range, 1))} disabled={!valid} aria-label="Periodo siguiente" title="Periodo siguiente">
            <ChevronRight className="h-4 w-4" />
          </button>
          {can.seeTeamHours && (
            <label className="min-w-[180px] sm:ml-auto">
              <span className="label">Persona</span>
              <select className="input" value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="me">Mis horas</option>
                <option value="team">Todo el equipo</option>
                {people.map((m) => <option key={m.id} value={m.user_id}>{m.name}</option>)}
              </select>
            </label>
          )}
        </div>
        {!valid && <p role="alert" className="text-sm text-red-700">Elige una fecha de inicio y una de fin; el inicio no puede ser posterior.</p>}
        {valid && entries && (
          <p className="text-sm text-slate-600" aria-live="off">
            Total: <b className="mono text-slate-900">{fmtHM(sum(entries))}</b> · {entries.length} {entries.length === 1 ? 'registro' : 'registros'} en {days.length} {days.length === 1 ? 'día' : 'días'}
          </p>
        )}
      </div>

      {valid && error && <p role="alert" className="card p-4 text-sm text-red-700">{error}</p>}
      {valid && entries === null && !error && <p className="card p-6 text-center text-sm text-slate-600">Cargando…</p>}
      {valid && entries?.length === 0 && <p className="card p-6 text-center text-sm text-slate-600">No hay horas cargadas en este periodo.</p>}

      {valid && days.map(([k, list]) => (
        <section key={k} className="card overflow-hidden" aria-label={fmtDay(k)}>
          <header className="flex items-center justify-between border-b border-slate-200/80 px-5 py-2.5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{fmtDay(k)}</h3>
              {scope !== 'team' && <DaySpan list={list} now={now} />}
            </div>
            <span className="mono text-sm font-semibold text-slate-700">{fmtHM(sum(list))}</span>
          </header>
          <ul className="divide-y divide-slate-200/70">
            {list.map((e) => (
              <EntryRow
                key={e.id}
                e={e}
                mine={e.user_id === myId}
                person={scope === 'team' ? index?.memberByUser[e.user_id]?.name ?? 'Persona sin ficha' : null}
                onEdit={onEdit}
                onContinue={onContinue}
              />
            ))}
          </ul>
        </section>
      ))}
    </section>
  )
}

/** Entrada, salida y descanso de la jornada de una persona. */
function DaySpan({ list, now }) {
  const [d] = workdays(list, now)
  if (!d) return null
  return (
    <p className="text-xs text-slate-600">
      <span className="mono-sm">{fmtTime(d.start * 1000)} – {list.some((e) => e.running) ? 'ahora' : fmtTime(d.end * 1000)}</span>
      {d.pause >= 60 && <> · Descanso: <span className="mono-sm">{fmtHM(d.pause)}</span></>}
    </p>
  )
}

function EntryRow({ e, mine, person, onEdit, onContinue }) {
  const { now, running } = useTimetrack()
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-5 py-2.5 sm:grid-cols-[minmax(0,1fr)_120px_100px_72px]">
      <div className="min-w-0">
        <WorkLabel entry={e} />
        <p className="truncate text-xs text-slate-600">
          {person && <b className="font-semibold text-slate-800">{person} · </b>}
          {e.description || <span className="italic">Sin descripción</span>}
        </p>
        {e.external_refs.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{e.external_refs.map((r) => <RefChip key={r.id} r={r} />)}</div>}
      </div>
      <p className="mono hidden text-xs text-slate-500 sm:block">
        {fmtTime(e.started_at)} – {e.ended_at ? fmtTime(e.ended_at) : 'ahora'}
      </p>
      <p className={`mono text-right text-sm font-semibold ${e.running ? 'text-emerald-700' : 'text-slate-900'}`}>
        {fmtHM(seconds(e, now))}
        {e.billable && <span className="ml-1 text-emerald-600" title="Facturable">$</span>}
      </p>
      {/* Cada quien edita solo sus registros (la base rechaza el resto). */}
      {mine && (
        <div className="col-span-2 flex justify-end gap-1 sm:col-span-1">
          {!e.running && !running && (
            <button className="btn-ghost p-1.5" onClick={() => onContinue(e)} title="Continuar: nuevo registro con los mismos datos" aria-label="Continuar este trabajo">
              <Play className="h-4 w-4" />
            </button>
          )}
          <button className="btn-ghost p-1.5" onClick={() => onEdit(e)} title="Editar" aria-label="Editar registro">
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      )}
    </li>
  )
}

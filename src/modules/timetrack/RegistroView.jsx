import { useEffect, useMemo, useState } from 'react'
import { CalendarRange, ChevronDown, Pencil, Play, Plus, Square } from 'lucide-react'
import { ProgressBar, SectionCard, Toggle } from '../../core/ui/Primitives'
import { useTimetrack } from './state'
import { useToast } from '../../core/toast'
import { seconds } from './api'
import { EntryModal, RefChip, RefFields, WorkLabel, WorkSelect, emptyRef, parseWork, workValue } from './components'
import { STAGES, addDays, dayKey, fmtClock, fmtDay, fmtH, fmtHM, fmtTime, projectColor, startOfDay, startOfWeek } from './lib'

const DAYS = 14

export default function RegistroView() {
  const { api, catalog, index, reloadCatalog, running, now, run, version, memberId } = useTimetrack()
  const [entries, setEntries] = useState(null)
  const [planned, setPlanned] = useState([])
  const [modal, setModal] = useState(null) // { entry } | { defaults }
  const [error, setError] = useState(null)
  const weekStart = startOfWeek(new Date())
  const weekKey = dayKey(weekStart)

  useEffect(() => {
    reloadCatalog()
  }, [reloadCatalog])

  useEffect(() => {
    let alive = true
    Promise.all([
      api.entries({ from: addDays(startOfDay(new Date()), -(DAYS - 1)) }),
      memberId ? api.allocations({ fromWeek: weekKey, toWeek: weekKey, memberId }) : [],
    ])
      .then(([list, allocs]) => {
        if (!alive) return
        setEntries(list)
        setPlanned(allocs)
        setError(null)
      })
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [api, version, memberId, weekKey])

  // Totales: una sola fuente para tarjetas, encabezados de día y plan semanal.
  const totals = useMemo(() => {
    const byDay = new Map()
    const byIntegration = new Map()
    let today = 0
    let week = 0
    let weekBill = 0
    const todayKey = dayKey(new Date())
    for (const e of entries ?? []) {
      const s = seconds(e, now)
      const k = dayKey(e.started_at)
      byDay.set(k, (byDay.get(k) ?? 0) + s)
      if (k === todayKey) today += s
      if (new Date(e.started_at) >= weekStart) {
        week += s
        if (e.billable) weekBill += s
        if (e.integration_id) byIntegration.set(e.integration_id, (byIntegration.get(e.integration_id) ?? 0) + s)
      }
    }
    return { byDay, byIntegration, today, week, weekBill }
  }, [entries, now, weekKey]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (running) document.title = `${fmtClock(seconds(running, now))} · novaFlow`
  }, [running, now])

  const me = index?.members[memberId]
  const plannedHours = planned.reduce((a, x) => a + x.hours, 0)
  const capacity = Number(me?.capacity) || 40

  const startOn = (work, extra = {}) =>
    run((a) => a.start({ ...parseWork(work, index), billable: true, ...extra }), 'Temporizador iniciado').catch(() => {})

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <TimerCard planned={planned.map((p) => p.integration_id)} onEdit={(entry) => setModal({ entry })} />

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Resumen">
        <Stat label="Hoy" value={fmtHM(totals.today)} />
        <Stat
          label="Esta semana"
          value={fmtHM(totals.week)}
          sub={plannedHours ? `de ${fmtH(plannedHours)} planificadas` : `capacidad ${fmtH(capacity)}`}
          pct={(totals.week / 3600 / (plannedHours || capacity)) * 100}
        />
        <Stat
          label="Facturable esta semana"
          value={fmtHM(totals.weekBill)}
          sub={`${totals.week ? Math.round((totals.weekBill / totals.week) * 100) : 0}% del total`}
          pct={totals.week ? (totals.weekBill / totals.week) * 100 : 0}
        />
      </section>

      <SectionCard
        icon={CalendarRange}
        title="Planificado para ti esta semana"
        subtitle={
          planned.length
            ? <><span className="mono-sm">{fmtH(plannedHours)}</span> planificadas de <span className="mono-sm">{fmtH(capacity)}</span> · registradas <span className="mono-sm">{fmtHM([...totals.byIntegration.values()].reduce((a, b) => a + b, 0))}</span></>
            : 'Se carga en Carga de trabajo → Mi Semana'
        }
      >
        {planned.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-slate-600">No tienes horas planificadas para esta semana.</p>
        ) : (
          <ul className="divide-y divide-slate-200/70 border-t border-slate-200/80">
            {planned.map((a) => {
              const i = index?.integrations[a.integration_id]
              const p = i && index.projects[i.project_id]
              const logged = totals.byIntegration.get(a.integration_id) ?? 0
              const pct = a.hours ? (logged / 3600 / a.hours) * 100 : 0
              const isRunning = running?.integration_id === a.integration_id
              return (
                <li key={a.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_150px_auto] ${isRunning ? 'bg-emerald-500/[0.06]' : ''}`}>
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 truncate text-sm font-semibold text-slate-900">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: projectColor(p?.color) }} aria-hidden="true" />
                      <span className="truncate">{i?.name ?? 'Interfaz eliminada'}</span>
                      {i?.blocked && <span className="badge bg-rose-500/10 text-red-700 ring-rose-500/30">Bloqueada</span>}
                    </p>
                    <p className="truncate text-xs text-slate-600">
                      {p?.name} · {i?.technology} · {STAGES[i?.stage] ?? i?.stage} · {i?.progress ?? 0}% avance
                    </p>
                    <ProgressBar value={pct} className="mt-1.5 h-1.5" color={pct > 100 ? 'bg-red-500' : 'bg-emerald-500'} />
                  </div>
                  <p className="mono hidden text-right text-sm sm:block">
                    <b className="text-slate-900">{fmtHM(logged)}</b>
                    <span className="text-slate-500"> / {fmtH(a.hours)}</span>
                  </p>
                  {isRunning ? (
                    <span className="badge bg-emerald-500/10 text-emerald-700 ring-emerald-500/30">En marcha</span>
                  ) : (
                    <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => startOn(`i:${a.integration_id}`, { description: i?.name })} disabled={!i} aria-label={`Iniciar temporizador en ${i?.name}`}>
                      <Play className="h-3.5 w-3.5" /> Iniciar
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </SectionCard>

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-slate-900">Últimos {DAYS} días</h2>
        <button className="btn-secondary" onClick={() => setModal({ defaults: {} })} disabled={!catalog}>
          <Plus className="h-4 w-4" /> Registro manual
        </button>
      </div>

      {error && <p className="card p-4 text-sm text-red-700">{error}</p>}
      {entries === null && !error && <p className="card p-6 text-center text-sm text-slate-600">Cargando…</p>}
      {entries?.length === 0 && (
        <p className="card p-6 text-center text-sm text-slate-600">Aún no hay registros. Inicia el temporizador o añade un registro manual.</p>
      )}
      {entries?.length > 0 && <EntryList entries={entries} totals={totals} onEdit={(entry) => setModal({ entry })} onContinue={(e) => startOn(workValue(e), { description: e.description, billable: e.billable, refs: e.external_refs })} />}

      <EntryModal open={Boolean(modal)} entry={modal?.entry} defaults={modal?.defaults} onClose={() => setModal(null)} />
    </div>
  )
}

function Stat({ label, value, sub, pct }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-slate-600">{label}</p>
      <p className="mono mt-1 text-2xl font-semibold text-slate-900">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-600">{sub}</p>}
      {pct !== undefined && <ProgressBar value={pct} className="mt-2 h-1.5" color={pct > 100 ? 'bg-red-500' : 'bg-blue-600'} />}
    </div>
  )
}

function TimerCard({ planned, onEdit }) {
  const { running, now, run, index } = useTimetrack()
  const toast = useToast()
  const [work, setWork] = useState('')
  const [description, setDescription] = useState('')
  const [billable, setBillable] = useState(true)
  const [showRef, setShowRef] = useState(false)
  const [ref, setRef] = useState(emptyRef)
  const [busy, setBusy] = useState(false)

  const toggle = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      if (running) {
        const done = await run((a) => a.stop())
        toast(`Tiempo registrado: ${fmtHM(done.duration_seconds)}`)
      } else {
        await run(
          (a) => a.start({ ...parseWork(work, index), description, billable, refs: ref.external_id.trim() ? [ref] : [] }),
          'Temporizador iniciado',
        )
        setDescription('')
        setRef(emptyRef)
        setShowRef(false)
      }
    } catch {
      /* avisado */
    } finally {
      setBusy(false)
    }
  }

  if (running) {
    return (
      <form onSubmit={toggle} className="card border-emerald-500/40 p-4 ring-1 ring-emerald-500/30" aria-label="Temporizador">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <WorkLabel entry={running} />
            <p className="truncate text-sm text-slate-600">{running.description || 'Sin descripción'}</p>
          </div>
          <p className="mono text-3xl font-semibold tabular-nums text-slate-900" role="timer" aria-label="Tiempo transcurrido">{fmtClock(seconds(running, now))}</p>
          <button className="btn-danger px-5 py-2.5" disabled={busy}>
            <Square className="h-4 w-4 fill-current" /> Detener
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden="true" />
          En marcha desde las <b className="mono-sm">{fmtTime(running.started_at)}</b>
          {running.billable && <span className="badge bg-emerald-500/10 text-emerald-700 ring-emerald-500/30">Facturable</span>}
          {running.external_refs.map((r) => <RefChip key={r.id} r={r} />)}
          <button type="button" className="btn-ghost ml-auto px-2 py-1 text-xs" onClick={() => onEdit(running)}>
            <Pencil className="h-3.5 w-3.5" /> Editar
          </button>
        </div>
      </form>
    )
  }

  return (
    <form onSubmit={toggle} className="card p-4" aria-label="Temporizador">
      <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(200px,300px)_auto_auto] md:items-center">
        <label className="sr-only" htmlFor="tt-desc">Descripción</label>
        <input id="tt-desc" className="input" placeholder="¿En qué estás trabajando?" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
        <label className="sr-only" htmlFor="tt-work">Interfaz o proyecto</label>
        <WorkSelect id="tt-work" value={work} onChange={setWork} planned={planned} />
        <p className="mono hidden text-3xl font-semibold tabular-nums text-slate-400 md:block" aria-hidden="true">00:00:00</p>
        <button className="btn-primary justify-center px-5 py-2.5" disabled={busy || !work}>
          <Play className="h-4 w-4 fill-current" /> Iniciar
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <Toggle checked={billable} onChange={setBillable} label="Facturable" /> Facturable
        </label>
        <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setShowRef((v) => !v)} aria-expanded={showRef}>
          <ChevronDown className={`h-3.5 w-3.5 transition ${showRef ? 'rotate-180' : ''}`} /> Vincular ticket o tarea
        </button>
      </div>
      {showRef && <div className="mt-3"><RefFields value={ref} onChange={setRef} idPrefix="t-ref" /></div>}
    </form>
  )
}

function EntryList({ entries, totals, onEdit, onContinue }) {
  const { now, running } = useTimetrack()
  const days = useMemo(() => {
    const map = new Map()
    for (const e of entries) {
      const k = dayKey(e.started_at)
      if (!map.has(k)) map.set(k, [])
      map.get(k).push(e)
    }
    return [...map.entries()]
  }, [entries])
  return (
    <div className="space-y-4">
      {days.map(([k, list]) => (
        <section key={k} className="card overflow-hidden" aria-label={fmtDay(k)}>
          <header className="flex items-center justify-between border-b border-slate-200/80 px-5 py-2.5">
            <h3 className="text-sm font-semibold text-slate-900">{fmtDay(k)}</h3>
            <span className="mono text-sm font-semibold text-slate-700">{fmtHM(totals.byDay.get(k) ?? 0)}</span>
          </header>
          <ul className="divide-y divide-slate-200/70">
            {list.map((e) => (
              <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-5 py-2.5 sm:grid-cols-[minmax(0,1fr)_120px_90px_auto]">
                <div className="min-w-0">
                  <WorkLabel entry={e} />
                  <p className="truncate text-xs text-slate-600">{e.description || <span className="italic">Sin descripción</span>}</p>
                  {e.external_refs.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{e.external_refs.map((r) => <RefChip key={r.id} r={r} />)}</div>}
                </div>
                <p className="mono hidden text-xs text-slate-500 sm:block">
                  {fmtTime(e.started_at)} – {e.ended_at ? fmtTime(e.ended_at) : 'ahora'}
                </p>
                <p className={`mono text-right text-sm font-semibold ${e.running ? 'text-emerald-700' : 'text-slate-900'}`}>
                  {fmtHM(seconds(e, now))}
                  {e.billable && <span className="ml-1 text-emerald-600" title="Facturable">$</span>}
                </p>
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
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

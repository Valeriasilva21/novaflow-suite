import { useEffect, useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import { ProgressBar, SectionCard } from '../../core/ui/Primitives'
import { useSuite } from '../../core/SuiteContext'
import { useTimetrack } from './state'
import { seconds } from './api'
import { KINDS, addDays, dayKey, downloadCsv, fmtDay, fmtH, fmtHM, projectColor, startOfWeek } from './lib'
import { RefFields, emptyRef } from './components'

const PRESETS = {
  week: { label: 'Esta semana', range: () => [startOfWeek(new Date()), addDays(startOfWeek(new Date()), 6)] },
  lastWeek: { label: 'Semana pasada', range: () => [addDays(startOfWeek(new Date()), -7), addDays(startOfWeek(new Date()), -1)] },
  month: { label: 'Este mes', range: () => { const d = new Date(); return [new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 0)] } },
  lastMonth: { label: 'Mes pasado', range: () => { const d = new Date(); return [new Date(d.getFullYear(), d.getMonth() - 1, 1), new Date(d.getFullYear(), d.getMonth(), 0)] } },
}

const GROUPS = {
  integration: 'Interfaz',
  project: 'Proyecto',
  person: 'Persona',
  day: 'Día',
  ref: 'Ticket / tarea',
}

export default function ReportesView() {
  const { can } = useSuite()
  const { api, index, version, memberId } = useTimetrack()
  const [preset, setPreset] = useState('week')
  const [range, setRange] = useState(() => PRESETS.week.range().map(dayKey))
  const [group, setGroup] = useState('integration')
  const [team, setTeam] = useState(can.isLead)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const pick = (key) => {
    setPreset(key)
    setRange(PRESETS[key].range().map(dayKey))
  }

  useEffect(() => {
    let alive = true
    const [from, to] = range
    const start = new Date(`${from}T00:00:00`)
    const end = addDays(new Date(`${to}T00:00:00`), 1)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return undefined
    setData(null)
    Promise.all([
      api.entries({ from: start, to: end, mine: !team }),
      api.allocations({ fromWeek: dayKey(startOfWeek(start)), toWeek: dayKey(startOfWeek(addDays(end, -1))), memberId: team ? null : memberId }),
    ])
      .then(([entries, allocations]) => {
        if (!alive) return
        setData({ entries, allocations })
        setError(null)
      })
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [api, range, team, version, memberId])

  const report = useMemo(() => (data && index ? buildReport(data, group, index) : null), [data, group, index])
  const showPlan = ['integration', 'project', 'person'].includes(group)

  const exportCsv = () => {
    const header = ['Fecha', 'Inicio', 'Fin', 'Horas', 'Persona', 'Proyecto', 'Interfaz', 'Descripción', 'Facturable', 'Vínculos']
    const rows = data.entries.map((e) => [
      dayKey(e.started_at),
      new Date(e.started_at).toLocaleTimeString('es'),
      e.ended_at ? new Date(e.ended_at).toLocaleTimeString('es') : '',
      (seconds(e) / 3600).toFixed(2).replace('.', ','),
      index.memberByUser[e.user_id]?.name ?? '',
      index.projects[e.project_id]?.name ?? '',
      index.integrations[e.integration_id]?.name ?? '',
      e.description ?? '',
      e.billable ? 'Sí' : 'No',
      e.external_refs.map((r) => `${r.provider}:${r.external_id}`).join(' '),
    ])
    downloadCsv(`horas_${range[0]}_${range[1]}.csv`, [header, ...rows])
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <section className="card space-y-3 p-4" aria-label="Filtros">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Periodo">
          {Object.entries(PRESETS).map(([k, p]) => (
            <button key={k} className={preset === k ? 'btn-primary px-3 py-1.5 text-xs' : 'btn-secondary px-3 py-1.5 text-xs'} onClick={() => pick(k)} aria-pressed={preset === k}>
              {p.label}
            </button>
          ))}
          <label className="flex items-center gap-1 text-xs text-slate-600">
            <span className="sr-only">Desde</span>
            <input type="date" className="input py-1 text-xs" value={range[0]} onChange={(e) => { setPreset(null); setRange([e.target.value, range[1]]) }} />
          </label>
          <label className="flex items-center gap-1 text-xs text-slate-600">
            – <span className="sr-only">Hasta</span>
            <input type="date" className="input py-1 text-xs" value={range[1]} onChange={(e) => { setPreset(null); setRange([range[0], e.target.value]) }} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-600">Agrupar por</span>
          {Object.entries(GROUPS).filter(([k]) => k !== 'person' || team).map(([k, l]) => (
            <button key={k} className={group === k ? 'btn-primary px-3 py-1.5 text-xs' : 'btn-secondary px-3 py-1.5 text-xs'} onClick={() => setGroup(k)} aria-pressed={group === k}>
              {l}
            </button>
          ))}
          {can.isLead && (
            <div className="ml-auto flex gap-1 rounded-full border border-edge/80 bg-white/60 p-0.5" role="group" aria-label="Alcance">
              {[[false, 'Mis horas'], [true, 'Todo el equipo']].map(([v, l]) => (
                <button key={l} onClick={() => { setTeam(v); if (!v && group === 'person') setGroup('integration') }} aria-pressed={team === v}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${team === v ? 'bg-blue-600 text-snow' : 'text-slate-700'}`}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {error && <p className="card p-4 text-sm text-red-700">{error}</p>}
      {!report && !error && <p className="card p-6 text-center text-sm text-slate-600">Cargando…</p>}
      {report && (
        <>
          <section className="grid gap-3 sm:grid-cols-3" aria-label="Totales">
            <Total label="Registrado" value={fmtHM(report.total)} />
            <Total label="Planificado" value={fmtH(report.planned)} sub={report.planned ? `${Math.round((report.total / 3600 / report.planned) * 100)}% cumplido` : 'Sin carga planificada'} />
            <Total label="Facturable" value={fmtHM(report.billable)} sub={`${report.total ? Math.round((report.billable / report.total) * 100) : 0}% del registrado`} />
          </section>

          <SectionCard
            title={`Por ${GROUPS[group].toLowerCase()}`}
            subtitle={`${data.entries.length} registros${team ? ' del equipo' : ''}`}
            actions={<button className="btn-secondary" onClick={exportCsv} disabled={!data.entries.length}><Download className="h-4 w-4" /> CSV</button>}
          >
            {report.rows.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-slate-600">No hay horas en este periodo.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-y border-slate-200/80 text-left text-xs text-slate-600">
                      <th className="px-5 py-2 font-medium">{GROUPS[group]}</th>
                      {showPlan && <th className="px-3 py-2 text-right font-medium">Planificado</th>}
                      <th className="px-3 py-2 text-right font-medium">Registrado</th>
                      {showPlan && <th className="px-3 py-2 text-right font-medium">Diferencia</th>}
                      <th className="px-5 py-2 text-right font-medium">Facturable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {report.rows.map((r) => {
                      const diff = r.seconds / 3600 - r.planned
                      return (
                        <tr key={r.key}>
                          <td className="max-w-[22rem] px-5 py-2.5">
                            <p className="flex items-center gap-2 truncate font-medium text-slate-900">
                              {r.color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden="true" />}
                              <span className="truncate">{r.label}</span>
                            </p>
                            {r.sub && <p className="truncate text-xs text-slate-500">{r.sub}</p>}
                            {showPlan && r.planned > 0 && <ProgressBar value={(r.seconds / 3600 / r.planned) * 100} className="mt-1 h-1" color={diff > 0.05 ? 'bg-red-500' : 'bg-emerald-500'} />}
                          </td>
                          {showPlan && <td className="mono px-3 text-right text-slate-700">{r.planned ? fmtH(r.planned) : '—'}</td>}
                          <td className="mono px-3 text-right font-semibold text-slate-900">{fmtHM(r.seconds)}</td>
                          {showPlan && (
                            <td className={`mono px-3 text-right ${!r.planned ? 'text-slate-400' : diff > 0.05 ? 'text-red-700' : 'text-emerald-700'}`}>
                              {r.planned ? `${diff > 0 ? '+' : ''}${diff.toFixed(1).replace('.', ',')} h` : '—'}
                            </td>
                          )}
                          <td className="mono px-5 text-right text-slate-700">{fmtHM(r.billable)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </>
      )}

      <TicketLookup />
    </div>
  )
}

function Total({ label, value, sub }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-slate-600">{label}</p>
      <p className="mono mt-1 text-2xl font-semibold text-slate-900">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-600">{sub}</p>}
    </div>
  )
}

/** Agrupa registros (y la carga planificada, cuando aplica). */
function buildReport({ entries, allocations }, group, index) {
  const rows = new Map()
  const row = (key, init) => {
    if (!rows.has(key)) rows.set(key, { key, seconds: 0, billable: 0, planned: 0, ...init() })
    return rows.get(key)
  }
  const describe = {
    integration: (iid, pid) => {
      if (!iid) return { key: `p:${pid}`, init: () => ({ label: `${index.projects[pid]?.name ?? 'Proyecto'} (general)`, color: projectColor(index.projects[pid]?.color) }) }
      const i = index.integrations[iid]
      const p = index.projects[i?.project_id ?? pid]
      return { key: `i:${iid}`, init: () => ({ label: i?.name ?? 'Interfaz eliminada', sub: p?.name, color: projectColor(p?.color) }) }
    },
    project: (iid, pid) => {
      const p = index.projects[pid ?? index.integrations[iid]?.project_id]
      return { key: `p:${p?.id}`, init: () => ({ label: p?.name ?? 'Proyecto eliminado', color: projectColor(p?.color) }) }
    },
  }
  let total = 0
  let billable = 0
  const now = Date.now()
  for (const e of entries) {
    const s = seconds(e, now)
    total += s
    if (e.billable) billable += s
    let targets
    if (group === 'integration' || group === 'project') targets = [describe[group](e.integration_id, e.project_id)]
    else if (group === 'person') {
      const m = index.memberByUser[e.user_id]
      targets = [{ key: `m:${m?.id ?? e.user_id}`, init: () => ({ label: m?.name ?? 'Persona sin ficha' }) }]
    } else if (group === 'day') {
      const k = dayKey(e.started_at)
      targets = [{ key: k, init: () => ({ label: fmtDay(k) }) }]
    } else {
      targets = e.external_refs.length
        ? e.external_refs.map((r) => ({ key: `${r.provider}:${r.kind}:${r.external_id}`, init: () => ({ label: `${r.provider} · ${r.external_id}`, sub: [KINDS[r.kind], r.title].filter(Boolean).join(' · ') }) }))
        : [{ key: 'none', init: () => ({ label: 'Sin vincular' }) }]
    }
    for (const t of targets) {
      const r = row(t.key, t.init)
      r.seconds += s
      if (e.billable) r.billable += s
    }
  }
  let planned = 0
  if (['integration', 'project', 'person'].includes(group)) {
    for (const a of allocations) {
      planned += a.hours
      const t =
        group === 'person'
          ? { key: `m:${a.member_id}`, init: () => ({ label: index.members[a.member_id]?.name ?? 'Integrante' }) }
          : describe[group](a.integration_id, index.integrations[a.integration_id]?.project_id)
      row(t.key, t.init).planned += a.hours
    }
  } else {
    planned = allocations.reduce((a, x) => a + x.hours, 0)
  }
  const list = [...rows.values()].sort((a, b) =>
    group === 'day' ? b.key.localeCompare(a.key) : Math.max(b.seconds / 3600, b.planned) - Math.max(a.seconds / 3600, a.planned),
  )
  return { rows: list, total, billable, planned }
}

function TicketLookup() {
  const { api, index } = useTimetrack()
  const [ref, setRef] = useState(emptyRef)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const submit = async (e) => {
    e.preventDefault()
    if (!ref.external_id.trim()) return
    try {
      setResult({ ...(await api.externalTime(ref)), ref: { ...ref } })
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }
  return (
    <SectionCard icon={Search} title="Tiempo invertido en un ticket o tarea" subtitle="Suma las horas vinculadas a un ID de la tiquera o del gestor de tareas">
      <form onSubmit={submit} className="space-y-3 px-5 pb-5">
        <RefFields value={ref} onChange={setRef} idPrefix="lk" />
        <button className="btn-primary">Consultar</button>
        {error && <p className="text-sm text-red-700">{error}</p>}
        {result && (
          result.count ? (
            <p className="text-sm text-slate-700">
              <b className="mono">{fmtHM(result.total)}</b> en {result.count} registros ({fmtHM(result.billable)} facturables)
              {result.byUser.size > 1 && ' · ' + [...result.byUser.entries()].map(([u, s]) => `${index?.memberByUser[u]?.name ?? 'Otra persona'}: ${fmtHM(s)}`).join(' · ')}
            </p>
          ) : (
            <p className="text-sm text-slate-600">No hay horas registradas para {result.ref.provider} · {result.ref.external_id}.</p>
          )
        )}
      </form>
    </SectionCard>
  )
}


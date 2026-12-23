import { useEffect, useMemo, useState } from 'react'
import { Field, Toggle } from '../../core/ui/Primitives'
import { useTimetrack } from './state'
import { MAX_REPEAT_DAYS, addDays, fmtDay, fmtHM, fmtTime, parseDay, planDays, repeatError } from './lib'

/**
 * Horario que se repite en varios días. Muestra antes de guardar qué registros
 * se crearán y avisa al formulario con onPlan(bloques | null).
 */
export default function RepeatFields({ value, onChange, onPlan }) {
  const { api, version } = useTimetrack()
  const [busy, setBusy] = useState(null) // registros míos en esas fechas
  const [error, setError] = useState(null)
  const [excluded, setExcluded] = useState(() => new Set())
  const set = (k) => (v) => onChange({ ...value, [k]: v?.target ? v.target.value : v })

  const problem = repeatError(value)
  const { from, to } = value
  const datesOk = Boolean(from && to && from <= to) && (parseDay(to) - parseDay(from)) / 86_400_000 < MAX_REPEAT_DAYS + 1

  useEffect(() => {
    setBusy(null)
    setError(null)
    if (!datesOk) return undefined
    let alive = true
    api
      .overlapping(parseDay(from), addDays(parseDay(to), 1))
      .then((list) => alive && setBusy(list))
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [api, version, from, to, datesOk])

  const days = useMemo(() => (problem || !busy ? [] : planDays(value, busy)), [value, busy, problem])
  const active = useMemo(() => days.filter((d) => !excluded.has(d.key)), [days, excluded])
  const chosen = useMemo(() => active.flatMap((d) => d.blocks), [active])
  const ready = chosen.length > 0 && !active.some((d) => d.invalid)
  useEffect(() => {
    onPlan(ready ? chosen : null)
  }, [chosen, ready, onPlan])

  const total = chosen.reduce((a, b) => a + (b.end - b.start) / 1000, 0)
  const setDay = (key, field) => (e) =>
    onChange({ ...value, byDay: { ...value.byDay, [key]: { ...value.byDay[key], [field]: e.target.value } } })
  const toggleDay = (key) =>
    setExcluded((prev) => {
      const next = new Set(prev)
      if (!next.delete(key)) next.add(key)
      return next
    })

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Field label="Desde el día"><input type="date" className="input" required value={from} onChange={set('from')} /></Field>
        <Field label="Hasta el día"><input type="date" className="input" required value={to} onChange={set('to')} /></Field>
        <Field label="Entrada"><input type="time" className="input" required value={value.start} onChange={set('start')} /></Field>
        <Field label="Salida"><input type="time" className="input" required value={value.end} onChange={set('end')} /></Field>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <label className="flex items-center gap-3 text-sm text-slate-700">
          <Toggle checked={value.hasBreak} onChange={set('hasBreak')} label="Descontar descanso" /> Descontar descanso
        </label>
        <label className="flex items-center gap-3 text-sm text-slate-700">
          <Toggle checked={value.weekends} onChange={set('weekends')} label="Incluir fines de semana" /> Incluir fines de semana
        </label>
      </div>
      {value.hasBreak && (
        <div className="grid grid-cols-2 gap-4">
          <Field label="Descanso desde"><input type="time" className="input" required value={value.breakStart} onChange={set('breakStart')} /></Field>
          <Field label="Descanso hasta"><input type="time" className="input" required value={value.breakEnd} onChange={set('breakEnd')} /></Field>
        </div>
      )}

      {(problem || error) && <p role="alert" className="text-sm text-red-700">{problem || error}</p>}
      {!problem && !error && busy === null && <p className="text-sm text-slate-600">Revisando tus horas…</p>}
      {!problem && busy && days.length === 0 && (
        <p className="text-sm text-slate-600">No hay días laborables en esas fechas.</p>
      )}
      {days.length > 0 && (
        <div className="rounded-xl border border-slate-200/80">
          <p className="border-b border-slate-200/80 px-3 py-2 text-sm text-slate-700" aria-live="polite">
            Puedes ajustar el horario de cada día. Se crearán <b>{chosen.length} {chosen.length === 1 ? 'registro' : 'registros'}</b> · <b className="mono">{fmtHM(total)}</b>
          </p>
          <ul className="max-h-72 divide-y divide-slate-200/70 overflow-y-auto">
            {days.map((d) => {
              const on = !excluded.has(d.key)
              const name = fmtDay(d.key)
              const asTyped = d.blocks.length === 1 && fmtTime(d.blocks[0].start) === d.start && fmtTime(d.blocks[0].end) === d.end
              return (
                <li key={d.key} className="px-3 py-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <label className="flex min-w-[150px] flex-1 items-center gap-2.5 text-sm font-medium text-slate-900">
                      <input type="checkbox" checked={on} onChange={() => toggleDay(d.key)} /> {name}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input type="time" className="input w-auto px-2 py-1 text-xs" value={d.start} disabled={!on} onChange={setDay(d.key, 'start')} aria-label={`Entrada, ${name}`} />
                      <span className="text-xs text-slate-500">–</span>
                      <input type="time" className="input w-auto px-2 py-1 text-xs" value={d.end} disabled={!on} onChange={setDay(d.key, 'end')} aria-label={`Salida, ${name}`} />
                    </div>
                  </div>
                  {on && d.invalid && <p role="alert" className="mt-1 text-xs text-red-700">La salida debe ser posterior a la entrada.</p>}
                  {on && d.blocks.length > 0 && !asTyped && (
                    <p className="mono mt-1 text-xs text-slate-600">Se guarda: {d.blocks.map((b) => `${fmtTime(b.start)} – ${fmtTime(b.end)}`).join(' · ')}</p>
                  )}
                  {on && d.busy && <p className="mt-0.5 text-xs text-amber-700">{d.blocks.length ? 'Se respetan las horas que ya tienes registradas.' : 'Ya tienes ese horario registrado.'}</p>}
                  {on && d.future && <p className="mt-0.5 text-xs text-amber-700">Se omiten las horas que aún no han pasado.</p>}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

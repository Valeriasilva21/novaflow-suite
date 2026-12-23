// Jornadas y exportación a CSV: descansos visibles y totales por día y proyecto.
import { seconds } from './api'
import { dayKey, fmtHM, pad } from './lib'

const HOUR = 3600
/** Un hueco mayor entre dos registros del mismo trabajo ya no se une como descanso. */
const MAX_BREAK = 2 * HOUR

const startOf = (e) => new Date(e.started_at).getTime() / 1000
const span = (e, now) => ({ start: startOf(e), end: startOf(e) + seconds(e, now) })
const refsText = (e) => e.external_refs.map((r) => `${r.provider}:${r.external_id}`).sort().join(' ')
const workKey = (e) => JSON.stringify([e.project_id, e.integration_id, e.description ?? '', e.billable, refsText(e)])

/**
 * Jornadas de cada persona, por fecha: primera entrada, última salida, huecos
 * entre registros (descanso) y tiempo registrado. fin - inicio - descanso = horas.
 * `blocks` une los registros del mismo trabajo separados solo por un descanso.
 */
export function workdays(entries, now = Date.now()) {
  const map = new Map()
  for (const e of [...entries].sort((a, b) => startOf(a) - startOf(b))) {
    const { start, end } = span(e, now)
    const day = dayKey(e.started_at)
    const key = `${day}|${e.user_id}`
    if (!map.has(key)) map.set(key, { day, user_id: e.user_id, start, end: start, pause: 0, seconds: 0, blocks: [] })
    const d = map.get(key)
    const gap = Math.max(0, start - d.end)
    const last = d.blocks[d.blocks.length - 1]
    if (last && gap <= MAX_BREAK && workKey(last.entry) === workKey(e)) {
      last.end = end
      last.pause += gap
      last.seconds += end - start
    } else {
      d.blocks.push({ entry: e, start, end, pause: 0, seconds: end - start })
    }
    d.pause += gap
    d.end = Math.max(d.end, end)
    d.seconds += end - start
  }
  return [...map.values()]
}

const hours = (s) => (s / HOUR).toFixed(2).replace('.', ',')
const clock = (s) => {
  const d = new Date(s * 1000)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const weekday = (key) => new Date(`${key}T00:00:00`).toLocaleDateString('es', { weekday: 'long' })
const pauseText = (s) => (s ? fmtHM(s) : '')

/** Filas del CSV: resumen por día, resumen por proyecto y detalle. */
export function csvRows(entries, index, [from, to], now = Date.now()) {
  const person = (id) => index.memberByUser[id]?.name ?? 'Persona sin ficha'
  const days = workdays(entries, now)
  const total = days.reduce((a, d) => a + d.seconds, 0)

  const projects = new Map()
  for (const e of entries) {
    const name = index.projects[e.project_id]?.name ?? 'Proyecto eliminado'
    const p = projects.get(e.project_id) ?? { name, seconds: 0, billable: 0 }
    const s = seconds(e, now)
    p.seconds += s
    if (e.billable) p.billable += s
    projects.set(e.project_id, p)
  }
  const byProject = [...projects.values()].sort((a, b) => b.seconds - a.seconds)

  const rows = [
    [`Horas del ${from} al ${to}`],
    [],
    ['RESUMEN POR DÍA'],
    ['Fecha', 'Día', 'Persona', 'Entrada', 'Salida', 'Descanso', 'Tiempo', 'Horas'],
    ...days.map((d) => [d.day, weekday(d.day), person(d.user_id), clock(d.start), clock(d.end), pauseText(d.pause), fmtHM(d.seconds), hours(d.seconds)]),
    ['TOTAL', '', '', '', '', '', fmtHM(total), hours(total)],
    [],
    ['RESUMEN POR PROYECTO'],
    ['Proyecto', 'Tiempo', 'Horas', 'Horas facturables'],
    ...byProject.map((p) => [p.name, fmtHM(p.seconds), hours(p.seconds), hours(p.billable)]),
    ['TOTAL', fmtHM(total), hours(total), hours(byProject.reduce((a, p) => a + p.billable, 0))],
    [],
    ['DETALLE'],
    ['Fecha', 'Inicio', 'Fin', 'Descanso', 'Tiempo', 'Horas', 'Persona', 'Proyecto', 'Interfaz', 'Descripción', 'Facturable', 'Vínculos'],
    ...days.flatMap((d) =>
      d.blocks.map((b) => [
        d.day, clock(b.start), clock(b.end), pauseText(b.pause), fmtHM(b.seconds), hours(b.seconds), person(d.user_id),
        index.projects[b.entry.project_id]?.name ?? '', index.integrations[b.entry.integration_id]?.name ?? '',
        b.entry.description ?? '', b.entry.billable ? 'Sí' : 'No', refsText(b.entry),
      ]),
    ),
  ]
  // Todas las filas con el mismo ancho: Numbers y Excel abren bien las tres secciones.
  const width = Math.max(...rows.map((r) => r.length))
  return rows.map((r) => [...r, ...Array(width - r.length).fill('')])
}

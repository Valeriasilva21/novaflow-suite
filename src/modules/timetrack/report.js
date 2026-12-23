// Jornadas: une los registros de un mismo trabajo y calcula el descanso de cada día.
import { seconds } from './api'
import { dayKey } from './lib'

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

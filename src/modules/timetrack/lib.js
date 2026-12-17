// Utilidades de fechas y formato del módulo (hora local del navegador).

export const pad = (n) => String(n).padStart(2, '0')
export const dayKey = (d) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}
export const startOfDay = (d) => {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}
export const addDays = (d, n) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}
/** Lunes de la semana (como en Carga de trabajo). */
export const startOfWeek = (d) => {
  const x = startOfDay(d)
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x
}

export const fmtHM = (secs) => {
  if (secs > 0 && secs < 60) return '< 1 min'
  const m = Math.floor(secs / 60)
  const h = Math.floor(m / 60)
  return h ? `${h} h ${pad(m % 60)} min` : `${m} min`
}
export const fmtClock = (secs) => {
  const s = Math.max(0, Math.floor(secs))
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
}
export const fmtH = (h) => `${Number(h).toLocaleString('es', { maximumFractionDigits: 1 })} h`
export const fmtTime = (iso) => new Date(iso).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
export const fmtDay = (key) => {
  const today = dayKey(new Date())
  const yesterday = dayKey(addDays(new Date(), -1))
  if (key === today) return 'Hoy'
  if (key === yesterday) return 'Ayer'
  const d = new Date(`${key}T00:00:00`)
  const s = d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })
  return s[0].toUpperCase() + s.slice(1)
}
/** Valor para <input type="datetime-local"> en hora local. */
export const toLocalInput = (d) => {
  const x = new Date(d)
  return `${dayKey(x)}T${pad(x.getHours())}:${pad(x.getMinutes())}`
}

/** Colores de proyecto del módulo Carga de trabajo (clases de Tailwind en hex). */
const COLORS = {
  blue: '#2563eb', teal: '#0d9488', violet: '#7c3aed', amber: '#d97706', rose: '#e11d48', cyan: '#0891b2',
  indigo: '#4f46e5', orange: '#ea580c', emerald: '#059669', sky: '#0284c7', slate: '#475569', green: '#16a34a',
  red: '#dc2626', purple: '#9333ea', pink: '#db2777', fuchsia: '#c026d3', lime: '#65a30d', yellow: '#ca8a04',
}
export const projectColor = (name) => COLORS[name] ?? '#64748b'

export const KINDS = { ticket: 'Ticket', task: 'Tarea', other: 'Otro' }
export const STAGES = { backlog: 'Backlog', design: 'Diseño', build: 'Construcción', test: 'Pruebas', deploy: 'Despliegue', changes: 'Cambios' }

export function downloadCsv(filename, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = '﻿' + rows.map((r) => r.map(esc).join(';')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

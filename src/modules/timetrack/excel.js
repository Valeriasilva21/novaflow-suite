// Reporte de horas en Excel: Resumen, Por día y Detalle. Los totales son
// fórmulas sobre la hoja Detalle, así que se recalculan si se corrige un dato.
import { seconds } from './api'
import { dayKey, fmtHM } from './lib'
import { workdays } from './report'

const C = { ink: 'FF1E1B4B', brand: 'FF4F46E5', soft: 'FFEEF2FF', zebra: 'FFF8FAFC', line: 'FFE2E8F0', text: 'FF1E293B', muted: 'FF64748B', white: 'FFFFFFFF' }
const HOURS = '#,##0.00'
const font = (o = {}) => ({ name: 'Arial', size: 10, color: { argb: C.text }, ...o })
const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })
const bottom = (argb = C.line, style = 'thin') => ({ bottom: { style, color: { argb } } })

const pad = (n) => String(n).padStart(2, '0')
const [DAY, HOUR] = [86_400, 3600]
/** Fecha y hora locales como número de serie de Excel (sin corrimientos de zona horaria). */
const dateSerial = (key) => Date.parse(`${key}T00:00:00Z`) / 86_400_000 + 25_569
const timeSerial = (s) => {
  const d = new Date(s * 1000)
  return (d.getHours() * HOUR + d.getMinutes() * 60 + d.getSeconds()) / DAY
}
const cap = (s) => s[0].toUpperCase() + s.slice(1)
const dmy = (key) => key.split('-').reverse().join('/')

function periodLabel([from, to]) {
  const a = new Date(`${from}T00:00:00`)
  const lastDay = dayKey(new Date(a.getFullYear(), a.getMonth() + 1, 0))
  const range = from === to ? dmy(from) : `${dmy(from)} – ${dmy(to)}`
  return a.getDate() === 1 && to === lastDay ? `${cap(a.toLocaleDateString('es', { month: 'long' }))} ${a.getFullYear()}  ·  ${range}` : range
}

/** Nombre visible único por id: las fórmulas suman por nombre y dos iguales se mezclarían. */
function uniqueNames(nameOf) {
  const byId = new Map()
  const used = new Set()
  return (id) => {
    if (!byId.has(id)) {
      const base = nameOf(id)
      let name = base
      for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n})`
      used.add(name.toLowerCase())
      byId.set(id, name)
    }
    return byId.get(id)
  }
}

/** Título de la hoja y encabezado de tabla. */
function banner(ws, title, subtitle, cols) {
  for (const r of [1, 2]) for (let c = 1; c <= cols; c++) ws.getCell(r, c).fill = fill(C.ink)
  ws.mergeCells(1, 2, 1, cols)
  ws.mergeCells(2, 2, 2, cols)
  ws.getRow(1).height = 32
  ws.getRow(2).height = 22
  Object.assign(ws.getCell(1, 2), { value: title, font: font({ size: 18, bold: true, color: { argb: C.white } }), alignment: { vertical: 'bottom' } })
  Object.assign(ws.getCell(2, 2), { value: subtitle, font: font({ color: { argb: 'FFC7D2FE' } }), alignment: { vertical: 'top' } })
}
function tableHead(ws, row, labels, numeric = []) {
  // Una columna de texto justo después de una numérica lleva sangría para no quedar pegada.
  const indent = (i) => (!numeric.includes(i) && numeric.includes(i - 1) ? { indent: 1 } : {})
  ws.getRow(row).height = 22
  labels.forEach((label, i) => {
    Object.assign(ws.getCell(row, i + 2), {
      value: label, font: font({ bold: true, color: { argb: C.white } }), fill: fill(C.brand),
      alignment: { vertical: 'middle', horizontal: numeric.includes(i) ? 'right' : 'left', wrapText: true, ...indent(i) },
    })
  })
}
function put(ws, row, i, value, { numFmt, right, zebra, bold, wrap, total, indent } = {}) {
  Object.assign(ws.getCell(row, i + 2), {
    value, font: font({ bold: Boolean(bold || total) }), border: total ? { top: { style: 'medium', color: { argb: C.brand } } } : bottom(),
    alignment: { vertical: 'middle', horizontal: right ? 'right' : 'left', wrapText: Boolean(wrap), ...(indent ? { indent } : {}) },
    ...(numFmt ? { numFmt } : {}), ...(total ? { fill: fill(C.soft) } : zebra ? { fill: fill(C.zebra) } : {}),
  })
}
const page = (orientation, repeat) => ({
  paperSize: 9, orientation, fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true,
  margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 }, ...(repeat ? { printTitlesRow: repeat } : {}),
})

export function buildWorkbook(ExcelJS, entries, index, { range, scope, logo, now = Date.now() }) {
  const person = uniqueNames((id) => index.memberByUser[id]?.name ?? 'Persona sin ficha')
  const project = uniqueNames((id) => index.projects[id]?.name ?? 'Proyecto eliminado')
  const days = workdays(entries, now)
  const lines = days.flatMap((d) => d.blocks.map((b) => ({ ...b, day: d.day, user_id: d.user_id })))
  const total = lines.reduce((a, l) => a + l.seconds, 0)
  const team = new Set(days.map((d) => d.user_id)).size > 1
  const period = periodLabel(range)

  const wb = new ExcelJS.Workbook()
  wb.creator = 'novaFlow by Weinnova'
  wb.created = new Date(now)
  wb.calcProperties.fullCalcOnLoad = true
  const sheet = (name, orientation, repeat, ySplit) =>
    wb.addWorksheet(name, {
      properties: { defaultRowHeight: 18, tabColor: { argb: C.brand } },
      pageSetup: page(orientation, repeat),
      headerFooter: { oddFooter: '&L&8novaFlow by Weinnova&C&8&A&R&8Página &P de &N' },
      views: [{ showGridLines: false, ...(ySplit ? { state: 'frozen', ySplit } : {}) }],
    })
  const summary = sheet('Resumen', 'portrait')
  const daily = sheet('Por día', 'portrait', '4:4', 4)
  const detail = sheet('Detalle', 'landscape', '4:4', 4)

  // ---- Detalle (datos de origen). Interfaz y Vínculos solo si se usan.
  const refs = (e) => e.external_refs.map((r) => `${r.provider}: ${r.external_id}`).join(', ')
  const cols = [
    { h: 'Fecha', w: 12, v: (l) => dateSerial(l.day), f: 'dd/mm/yyyy' },
    { h: 'Persona', w: 20, v: (l) => person(l.user_id), wrap: true },
    { h: 'Proyecto', w: 24, v: (l) => project(l.entry.project_id), wrap: true },
    { h: 'Interfaz', w: 24, v: (l) => index.integrations[l.entry.integration_id]?.name ?? '', wrap: true, optional: true },
    { h: 'Descripción', w: 46, v: (l) => l.entry.description ?? '', wrap: true },
    { h: 'Vínculos', w: 20, v: (l) => refs(l.entry), wrap: true, optional: true },
    { h: 'Entrada', w: 10, v: (l) => timeSerial(l.start), f: 'hh:mm', right: true },
    { h: 'Salida', w: 10, v: (l) => timeSerial(l.end), f: 'hh:mm', right: true },
    { h: 'Descanso', w: 11, v: (l) => (l.pause ? l.pause / DAY : null), f: '[h]:mm', right: true },
    { h: 'Horas', w: 10, v: (l) => l.seconds / HOUR, f: HOURS, right: true, bold: true },
    { h: 'Facturable', w: 13, v: (l) => (l.entry.billable ? 'Sí' : 'No'), indent: 1 },
  ].filter((c) => !c.optional || lines.some((l) => c.v(l)))
  banner(detail, 'Detalle de horas', `${scope}  ·  ${period}`, cols.length + 1)
  detail.columns = [{ width: 2 }, ...cols.map((c) => ({ width: c.w }))]
  detail.getRow(3).height = 8
  tableHead(detail, 4, cols.map((c) => c.h), cols.flatMap((c, i) => (c.right ? [i] : [])))
  const first = 5
  const last = first + lines.length - 1
  lines.forEach((l, n) => {
    const r = first + n
    const values = cols.map((c) => c.v(l))
    cols.forEach((c, i) => put(detail, r, i, values[i], { numFmt: c.f, right: c.right, wrap: c.wrap, bold: c.bold, indent: c.indent, zebra: n % 2 }))
    const rows = Math.max(...cols.map((c, i) => (c.wrap ? Math.ceil((String(values[i]).length * 1.1) / c.w) || 1 : 1)))
    detail.getRow(r).height = Math.max(18, rows * 13 + 5)
  })
  const letter = (h) => detail.getColumn(cols.findIndex((c) => c.h === h) + 2).letter
  const ref = (h) => `Detalle!$${letter(h)}$${first}:$${letter(h)}$${last}`
  const hoursCol = letter('Horas')
  cols.forEach((c, i) => {
    // SUBTOTAL: al filtrar, el total es el de las filas visibles.
    const v = c.h === 'Horas' ? { formula: `SUBTOTAL(109,${hoursCol}${first}:${hoursCol}${last})`, result: total / HOUR } : i === 0 ? 'Total' : null
    put(detail, last + 1, i, v, { total: true, right: c.right, numFmt: c.f })
  })
  detail.autoFilter = { from: { row: 4, column: 2 }, to: { row: last, column: cols.length + 1 } }

  // ---- Por día
  const dayHead = ['Fecha', 'Día', 'Persona', 'Entrada', 'Salida', 'Descanso', 'Horas']
  banner(daily, 'Horas por día', `${scope}  ·  ${period}`, dayHead.length + 1)
  daily.columns = [2, 13, 14, 26, 11, 11, 12, 12].map((width) => ({ width }))
  daily.getRow(3).height = 8
  tableHead(daily, 4, dayHead, [3, 4, 5, 6])
  days.forEach((d, n) => {
    const r = first + n
    const z = { zebra: n % 2 }
    put(daily, r, 0, dateSerial(d.day), { ...z, numFmt: 'dd/mm/yyyy' })
    put(daily, r, 1, cap(new Date(`${d.day}T00:00:00`).toLocaleDateString('es', { weekday: 'long' })), z)
    put(daily, r, 2, person(d.user_id), z)
    put(daily, r, 3, timeSerial(d.start), { ...z, numFmt: 'hh:mm', right: true })
    put(daily, r, 4, timeSerial(d.end), { ...z, numFmt: 'hh:mm', right: true })
    put(daily, r, 5, d.pause ? d.pause / DAY : null, { ...z, numFmt: '[h]:mm', right: true })
    put(daily, r, 6, { formula: `SUMIFS(${ref('Horas')},${ref('Fecha')},B${r},${ref('Persona')},D${r})`, result: d.seconds / HOUR }, { ...z, numFmt: HOURS, right: true, bold: true })
  })
  const dayLast = first + days.length - 1
  dayHead.forEach((_, i) =>
    put(daily, dayLast + 1, i, i === 6 ? { formula: `SUM(H${first}:H${dayLast})`, result: total / HOUR } : i === 0 ? 'Total' : null, { total: true, right: i > 2, numFmt: HOURS }),
  )

  // ---- Resumen
  banner(summary, 'Reporte de horas', `${scope}  ·  ${period}`, 6)
  summary.columns = [2, 36, 17, 17, 17, 24].map((width) => ({ width }))
  if (logo) summary.addImage(wb.addImage({ base64: logo, extension: 'png' }), { tl: { col: 5.72, row: 0.28 }, ext: { width: 42, height: 42 } })
  const billable = entries.reduce((a, e) => a + (e.billable ? seconds(e, now) : 0), 0)
  const kpis = [
    ['Horas registradas', { formula: `SUM(${ref('Horas')})`, result: total / HOUR }, HOURS],
    [team ? 'Jornadas' : 'Días trabajados', { formula: `COUNT('Por día'!$B$${first}:$B$${dayLast})`, result: days.length }, '0'],
    [team ? 'Promedio por jornada' : 'Promedio por día', { formula: 'IF(C5=0,0,B5/C5)', result: total / HOUR / days.length }, HOURS],
    ['Horas facturables', { formula: `SUMIFS(${ref('Horas')},${ref('Facturable')},"Sí")`, result: billable / HOUR }, HOURS],
    ['% facturable', { formula: 'IF(B5=0,0,E5/B5)', result: total ? billable / total : 0 }, '0%'],
  ]
  summary.getRow(3).height = 12
  summary.getRow(4).height = 20
  summary.getRow(5).height = 32
  kpis.forEach(([label, value, numFmt], i) => {
    Object.assign(summary.getCell(4, i + 2), { value: label, font: font({ size: 9, color: { argb: C.muted } }), fill: fill(C.soft), alignment: { vertical: 'bottom', horizontal: 'left', indent: 1 } })
    Object.assign(summary.getCell(5, i + 2), { value, numFmt, font: font({ size: 18, bold: true, color: { argb: C.brand } }), fill: fill(C.soft), border: bottom(C.brand, 'medium'), alignment: { vertical: 'middle', horizontal: 'left', indent: 1 } })
  })

  let row = 7
  const breakdown = (title, column, nameOf, idOf) => {
    const groups = new Map()
    for (const l of lines) {
      const name = nameOf(idOf(l))
      const g = groups.get(name) ?? { name, seconds: 0, billable: 0 }
      g.seconds += l.seconds
      if (l.entry.billable) g.billable += l.seconds
      groups.set(name, g)
    }
    const list = [...groups.values()].sort((a, b) => b.seconds - a.seconds)
    Object.assign(summary.getCell(row, 2), { value: title, font: font({ size: 13, bold: true, color: { argb: C.ink } }) })
    summary.getRow(row).height = 24
    tableHead(summary, row + 1, [column, 'Horas', '% del total', 'Facturables', 'Proporción'], [1, 2, 3])
    const a = row + 2
    const end = a + list.length - 1
    list.forEach((g, n) => {
      const r = a + n
      const z = { zebra: n % 2 }
      const share = total ? g.seconds / total : 0
      put(summary, r, 0, g.name, { ...z, wrap: true })
      put(summary, r, 1, { formula: `SUMIFS(${ref('Horas')},${ref(column)},B${r})`, result: g.seconds / HOUR }, { ...z, numFmt: HOURS, right: true, bold: true })
      put(summary, r, 2, { formula: `IF($C$${end + 1}=0,0,C${r}/$C$${end + 1})`, result: share }, { ...z, numFmt: '0.0%', right: true })
      put(summary, r, 3, { formula: `SUMIFS(${ref('Horas')},${ref(column)},B${r},${ref('Facturable')},"Sí")`, result: g.billable / HOUR }, { ...z, numFmt: HOURS, right: true })
      put(summary, r, 4, { formula: `REPT("█",ROUND(D${r}*16,0))`, result: '█'.repeat(Math.round(share * 16)) }, { ...z, indent: 1 })
      summary.getCell(r, 6).font = font({ size: 9, color: { argb: C.brand } })
      summary.getRow(r).height = Math.max(20, Math.ceil(g.name.length / 34) * 13 + 7)
    })
    put(summary, end + 1, 0, 'Total', { total: true })
    put(summary, end + 1, 1, { formula: `SUM(C${a}:C${end})`, result: total / HOUR }, { total: true, right: true, numFmt: HOURS })
    put(summary, end + 1, 2, { formula: `SUM(D${a}:D${end})`, result: total ? 1 : 0 }, { total: true, right: true, numFmt: '0.0%' })
    put(summary, end + 1, 3, { formula: `SUM(E${a}:E${end})`, result: billable / HOUR }, { total: true, right: true, numFmt: HOURS })
    put(summary, end + 1, 4, null, { total: true })
    summary.getRow(end + 1).height = 20
    row = end + 3
  }
  breakdown('Horas por proyecto', 'Proyecto', project, (l) => l.entry.project_id)
  if (team) breakdown('Horas por persona', 'Persona', person, (l) => l.user_id)

  const made = new Date(now)
  const note = (text) => {
    Object.assign(summary.getCell(row, 2), { value: text, font: font({ size: 8, italic: true, color: { argb: C.muted } }) })
    row += 1
  }
  note(`Horas en formato decimal: 8,50 equivale a ${fmtHM(8.5 * HOUR)}. El descanso no cuenta como hora registrada.`)
  note(`Generado con novaFlow el ${pad(made.getDate())}/${pad(made.getMonth() + 1)}/${made.getFullYear()} a las ${pad(made.getHours())}:${pad(made.getMinutes())}.`)
  return wb
}

/** Logo como PNG para la portada; si falla, el reporte sale sin él. */
async function logoPng() {
  try {
    const img = new Image()
    img.src = `${import.meta.env.BASE_URL}favicon.svg`
    await img.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: 168, height: 168 })
    canvas.getContext('2d').drawImage(img, 0, 0, 168, 168)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

/** Genera y descarga el reporte. ExcelJS pesa bastante: se carga solo al usarlo. */
export async function downloadExcel(entries, index, { range, scope }) {
  const [{ default: ExcelJS }, logo] = await Promise.all([import('exceljs/dist/exceljs.min.js'), logoPng()])
  const buffer = await buildWorkbook(ExcelJS, entries, index, { range, scope, logo }).xlsx.writeBuffer()
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  a.download = `Reporte_horas_${range[0]}_${range[1]}.xlsx`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

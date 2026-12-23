// Datos del módulo Registro de horas. Habla directamente con Supabase con la
// sesión del usuario; los permisos los aplica la base (RLS):
//   * cada persona ve y edita sus registros; el líder ve los de todo el equipo;
//   * los proyectos e interfaces son los del módulo Carga de trabajo.

const ENTRY =
  'id,user_id,project_id,integration_id,description,billable,started_at,ended_at,duration_seconds,created_at,' +
  'external_refs(id,provider,kind,external_id,url,title,created_at)'

const PAGE = 1000

export class ApiError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

export function fromSupabase(err) {
  const msg = err?.message || 'Error'
  const c = err?.code
  if (c === '23P01') return new ApiError('time_overlap', 'Ese horario se cruza con otro registro tuyo.')
  if (c === '23505' && /running/.test(msg)) return new ApiError('timer_running', 'Ya tienes un temporizador en marcha.')
  if (c === '23505') return new ApiError('conflict', 'Eso ya existe.')
  if (c === '23514') return new ApiError('invalid_range', 'El rango de horas no es válido.')
  if (c === '22007') return new ApiError('future', 'No se pueden registrar horas en el futuro.')
  if (c === '42501' || /row-level security/i.test(msg)) return new ApiError('forbidden', 'No tienes permiso para esto.')
  if (c === 'PGRST106') return new ApiError('schema', 'Falta exponer el esquema "timetrack" en Supabase (Data API → Exposed schemas).')
  return new ApiError(c || 'error', msg)
}

const unwrap = ({ data, error }) => {
  if (error) throw fromSupabase(error)
  return data
}

const norm = (e) =>
  e && {
    ...e,
    running: !e.ended_at,
    external_refs: [...(e.external_refs ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at)),
  }

export const seconds = (e, now = Date.now()) =>
  e.duration_seconds ?? Math.max(0, Math.floor((now - new Date(e.started_at).getTime()) / 1000))

const cleanRef = ({ provider, kind, external_id, url, title }) => ({
  provider: provider.trim().toLowerCase(),
  kind,
  external_id: String(external_id).trim(),
  url: url?.trim() || null,
  title: title?.trim() || null,
})

export function createApi(supabase, userId) {
  const tt = supabase.schema('timetrack')

  async function getEntry(id) {
    return norm(unwrap(await tt.from('time_entries').select(ENTRY).eq('id', id).single()))
  }

  async function running() {
    return norm(unwrap(await tt.from('time_entries').select(ENTRY).eq('user_id', userId).is('ended_at', null).maybeSingle()))
  }

  async function addRefs(entryId, refs) {
    const list = (refs ?? []).filter((r) => r?.provider && r?.external_id)
    if (!list.length) return
    unwrap(await tt.from('external_refs').insert(list.map((r) => ({ ...cleanRef(r), time_entry_id: entryId }))))
  }

  async function create(fields, refs) {
    const row = unwrap(
      await tt
        .from('time_entries')
        .insert({
          user_id: userId,
          project_id: fields.project_id,
          integration_id: fields.integration_id || null,
          description: fields.description?.trim() || null,
          billable: Boolean(fields.billable),
          started_at: fields.started_at,
          ended_at: fields.ended_at ?? null,
        })
        .select('id')
        .single(),
    )
    try {
      await addRefs(row.id, refs)
    } catch (err) {
      await tt.from('time_entries').delete().eq('id', row.id)
      throw err
    }
    return getEntry(row.id)
  }

  /** Varios registros iguales en distintos horarios: se guardan todos o ninguno. */
  async function createMany(fields, blocks, refs) {
    const rows = unwrap(
      await tt
        .from('time_entries')
        .insert(
          blocks.map((b) => ({
            user_id: userId,
            project_id: fields.project_id,
            integration_id: fields.integration_id || null,
            description: fields.description?.trim() || null,
            billable: Boolean(fields.billable),
            started_at: new Date(b.start).toISOString(),
            ended_at: new Date(b.end).toISOString(),
          })),
        )
        .select('id'),
    )
    const list = (refs ?? []).filter((r) => r?.provider && r?.external_id)
    if (!list.length) return
    const { error } = await tt
      .from('external_refs')
      .insert(rows.flatMap((row) => list.map((r) => ({ ...cleanRef(r), time_entry_id: row.id }))))
    if (error) {
      await tt.from('time_entries').delete().in('id', rows.map((r) => r.id))
      throw fromSupabase(error)
    }
  }

  async function stop(endedAt) {
    const r = await running()
    if (!r) throw new ApiError('no_timer', 'No hay ningún temporizador en marcha.')
    const start = new Date(r.started_at).getTime()
    const end = endedAt ? new Date(endedAt).getTime() : Math.max(Date.now(), start + 1000)
    unwrap(await tt.from('time_entries').update({ ended_at: new Date(end).toISOString() }).eq('id', r.id))
    return getEntry(r.id)
  }

  return {
    running,
    getEntry,
    stop,
    /** Inicia el temporizador (detiene antes el que esté en marcha). */
    async start({ project_id, integration_id, description, billable, refs }) {
      if (await running()) await stop()
      return create({ project_id, integration_id, description, billable, started_at: new Date().toISOString() }, refs)
    },
    createManual: (fields, refs) => create(fields, refs),
    createMany,
    /** Mis registros que ocupan algo de [from, to), incluido el temporizador en marcha. */
    async overlapping(from, to) {
      return unwrap(
        await tt
          .from('time_entries')
          .select(ENTRY)
          .eq('user_id', userId)
          .lt('started_at', new Date(to).toISOString())
          .or(`ended_at.gt."${new Date(from).toISOString()}",ended_at.is.null`)
          .order('started_at')
          .limit(PAGE),
      ).map(norm)
    },
    async update(id, fields) {
      unwrap(await tt.from('time_entries').update(fields).eq('id', id).eq('user_id', userId).select('id').single())
      return getEntry(id)
    },
    async remove(id) {
      unwrap(await tt.from('time_entries').delete().eq('id', id).eq('user_id', userId))
    },
    async addRef(entryId, ref) {
      await addRefs(entryId, [ref])
    },
    async removeRef(refId) {
      unwrap(await tt.from('external_refs').delete().eq('id', refId))
    },

    /**
     * Registros en [from, to). mine=false trae los de todo el equipo, o los de
     * `userId` si se indica (solo líder, por RLS). Se lee por páginas: Supabase
     * devuelve como máximo 1000 filas por consulta.
     */
    async entries({ from, to, mine = true, userId: other = null }) {
      const rows = []
      for (;;) {
        let q = tt.from('time_entries').select(ENTRY).order('started_at', { ascending: false }).order('id')
        if (from) q = q.gte('started_at', new Date(from).toISOString())
        if (to) q = q.lt('started_at', new Date(to).toISOString())
        if (mine) q = q.eq('user_id', userId)
        else if (other) q = q.eq('user_id', other)
        const page = unwrap(await q.range(rows.length, rows.length + PAGE - 1))
        rows.push(...page)
        if (page.length < PAGE) return rows.map(norm)
      }
    },

    /** Proyectos, interfaces e integrantes del módulo Carga de trabajo. */
    async catalog() {
      const [projects, integrations, members] = await Promise.all([
        supabase.from('projects').select('id,code,name,color').order('name').then(unwrap),
        supabase.from('integrations').select('id,project_id,name,technology,stage,progress,blocked,owner_id').order('name').then(unwrap),
        supabase.from('members').select('id,name,capacity,color,user_id,active').order('name').then(unwrap),
      ])
      return { projects, integrations, members }
    },

    /** Horas planificadas (cargabilidad) entre dos lunes, de un integrante o de todos. */
    async allocations({ fromWeek, toWeek, memberId }) {
      let q = supabase.from('allocations').select('id,member_id,integration_id,week_start,hours').gte('week_start', fromWeek).lte('week_start', toWeek)
      if (memberId) q = q.eq('member_id', memberId)
      return unwrap(await q).map((a) => ({ ...a, hours: Number(a.hours) }))
    },

    /** Tiempo invertido en una tarea o ticket de otro sistema (registros visibles para mí). */
    async externalTime({ provider, kind, external_id }) {
      const rows = unwrap(
        await tt
          .from('external_refs')
          .select('time_entry_id,time_entries!inner(id,user_id,billable,started_at,ended_at,duration_seconds)')
          .eq('provider', provider.trim().toLowerCase())
          .eq('kind', kind)
          .eq('external_id', external_id.trim()),
      )
      const entries = new Map(rows.map((r) => [r.time_entry_id, r.time_entries]))
      const byUser = new Map()
      let total = 0
      let billable = 0
      for (const e of entries.values()) {
        const s = seconds(e)
        total += s
        if (e.billable) billable += s
        byUser.set(e.user_id, (byUser.get(e.user_id) ?? 0) + s)
      }
      return { total, billable, count: entries.size, byUser }
    },
  }
}

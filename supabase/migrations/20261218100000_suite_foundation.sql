-- Weinnova Suite · base común de los módulos.
--
-- Un solo sistema con dos módulos sobre los mismos datos:
--   * Carga de trabajo (novaFlow): tablas members, projects, integrations,
--     allocations y comments en el esquema public.
--   * Registro de horas (Timetrack): esquema timetrack.
--
-- Identidad: cada integrante (public.members) puede tener una cuenta de
-- Supabase Auth (members.user_id). El rol de acceso vive en el integrante:
--   lead       → ve y edita todo; ve las horas de todo el equipo.
--   consultant → ve el trabajo del equipo; edita solo lo suyo.
-- El rol NO se guarda en user_metadata (lo puede editar el propio usuario).
--
-- Este archivo es aditivo para novaFlow: añade las políticas "suite_*" para
-- usuarios con sesión, pero aún NO quita el acceso abierto (open_*). Eso lo
-- hace 20261218110000_suite_cutover.sql cuando la app unificada esté
-- publicada. Timetrack sí pasa aquí a usar los proyectos de novaFlow.

-- ---------------------------------------------------------------------------
-- Identidad y roles
-- ---------------------------------------------------------------------------
create schema if not exists core_private;
revoke all on schema core_private from public, anon;
grant usage on schema core_private to authenticated;

alter table public.members
    add column if not exists user_id uuid unique references auth.users (id) on delete set null,
    add column if not exists email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    add column if not exists access_role text not null default 'consultant'
        check (access_role in ('lead', 'consultant'));
create unique index if not exists members_email_key on public.members (lower(email)) where email is not null;

-- Integrante de la sesión actual (solo integrantes activos).
create or replace function core_private.my_member_id()
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select m.id from public.members m
    where m.user_id = (select auth.uid()) and m.active
    limit 1;
$$;

create or replace function core_private.is_team()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (select 1 from public.members m where m.user_id = (select auth.uid()) and m.active);
$$;

create or replace function core_private.is_lead()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.members m
        where m.user_id = (select auth.uid()) and m.active and m.access_role = 'lead'
    );
$$;

-- ¿La interfaz es de este integrante (responsable o con horas asignadas)?
create or replace function core_private.works_on(p_integration text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.integrations i
        where i.id = p_integration and i.owner_id = core_private.my_member_id()
    ) or exists (
        select 1 from public.allocations a
        where a.integration_id = p_integration and a.member_id = core_private.my_member_id()
    );
$$;

revoke all on all functions in schema core_private from public, anon;
grant execute on all functions in schema core_private to authenticated;

-- Al entrar por primera vez: vincula la cuenta con el integrante cuyo correo
-- coincide (el líder escribe el correo en Equipo). Devuelve el perfil.
create or replace function public.suite_profile()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_uid uuid := (select auth.uid());
    v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
    v_member public.members;
begin
    if v_uid is null then
        raise exception 'not signed in' using errcode = '42501';
    end if;
    select * into v_member from public.members where user_id = v_uid;
    if not found and v_email <> '' then
        update public.members set user_id = v_uid
        where lower(email) = v_email and user_id is null
        returning * into v_member;
    end if;
    if v_member.id is null then
        return json_build_object('linked', false, 'email', v_email);
    end if;
    return json_build_object(
        'linked', true,
        'active', v_member.active,
        'member_id', v_member.id,
        'name', v_member.name,
        'access_role', v_member.access_role,
        'email', v_email
    );
end;
$$;
revoke all on function public.suite_profile() from public, anon;
grant execute on function public.suite_profile() to authenticated;

-- ---------------------------------------------------------------------------
-- Carga de trabajo (novaFlow): políticas para usuarios con sesión
-- ---------------------------------------------------------------------------
-- Lectura: todo el equipo ve todo (tablero, dashboard, matriz de carga).
create policy suite_select on public.members      for select to authenticated using (core_private.is_team());
create policy suite_select on public.projects     for select to authenticated using (core_private.is_team());
create policy suite_select on public.integrations for select to authenticated using (core_private.is_team());
create policy suite_select on public.allocations  for select to authenticated using (core_private.is_team());
create policy suite_select on public.comments     for select to authenticated using (core_private.is_team());

-- Equipo y proyectos: solo el líder.
create policy suite_insert on public.members for insert to authenticated with check (core_private.is_lead());
create policy suite_update on public.members for update to authenticated
    using (core_private.is_lead()) with check (core_private.is_lead());
create policy suite_delete on public.members for delete to authenticated using (core_private.is_lead());

create policy suite_insert on public.projects for insert to authenticated with check (core_private.is_lead());
create policy suite_update on public.projects for update to authenticated
    using (core_private.is_lead()) with check (core_private.is_lead());
create policy suite_delete on public.projects for delete to authenticated using (core_private.is_lead());

-- Interfaces: el líder todo; el consultor crea las suyas y edita en las que trabaja.
create policy suite_insert on public.integrations for insert to authenticated
    with check (core_private.is_lead() or owner_id = core_private.my_member_id());
create policy suite_update on public.integrations for update to authenticated
    using (core_private.is_lead() or core_private.works_on(id))
    with check (core_private.is_lead() or core_private.works_on(id) or owner_id = core_private.my_member_id());
create policy suite_delete on public.integrations for delete to authenticated using (core_private.is_lead());

-- Asignaciones semanales: el líder todas; el consultor las suyas.
create policy suite_insert on public.allocations for insert to authenticated
    with check (core_private.is_lead() or member_id = core_private.my_member_id());
create policy suite_update on public.allocations for update to authenticated
    using (core_private.is_lead() or member_id = core_private.my_member_id())
    with check (core_private.is_lead() or member_id = core_private.my_member_id());
create policy suite_delete on public.allocations for delete to authenticated
    using (core_private.is_lead() or member_id = core_private.my_member_id());

-- Comentarios: cada quien firma con su integrante; borra los suyos (el líder, cualquiera).
create policy suite_insert on public.comments for insert to authenticated
    with check (member_id = core_private.my_member_id());
create policy suite_delete on public.comments for delete to authenticated
    using (core_private.is_lead() or member_id = core_private.my_member_id());

-- Un consultor no puede cambiarse el rol ni vincular cuentas: members solo lo
-- escribe el líder (políticas de arriba). Además, nadie se quita a sí mismo
-- el rol de líder si es el último.
create or replace function core_private.keep_one_lead()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if (tg_op = 'DELETE' and old.access_role = 'lead')
       or (tg_op = 'UPDATE' and old.access_role = 'lead'
           and (new.access_role <> 'lead' or not new.active or new.user_id is distinct from old.user_id)) then
        if not exists (
            select 1 from public.members
            where access_role = 'lead' and active and user_id is not null and id <> old.id
        ) then
            raise exception 'Debe quedar al menos un líder con cuenta' using errcode = '23514';
        end if;
    end if;
    return coalesce(new, old);
end;
$$;
revoke all on function core_private.keep_one_lead() from public, anon, authenticated;
create trigger members_keep_one_lead
    before update or delete on public.members
    for each row execute function core_private.keep_one_lead();

-- ---------------------------------------------------------------------------
-- Registro de horas (Timetrack) sobre los proyectos e interfaces de novaFlow
-- ---------------------------------------------------------------------------
-- Copia de seguridad de los registros de prueba hechos con el Timetrack
-- independiente (sus proyectos propios desaparecen).
create table timetrack.legacy_entries_backup as
    select e.*, p.name as legacy_project_name,
           (select json_agg(r) from timetrack.external_refs r where r.time_entry_id = e.id) as legacy_refs
    from timetrack.time_entries e
    left join timetrack.projects p on p.id = e.project_id;
alter table timetrack.legacy_entries_backup enable row level security;
revoke all on timetrack.legacy_entries_backup from anon, authenticated;

-- Las políticas viejas dependen de project_id: se quitan primero.
drop policy if exists entries_select on timetrack.time_entries;
drop policy if exists entries_insert on timetrack.time_entries;
drop policy if exists entries_update on timetrack.time_entries;
drop policy if exists entries_delete on timetrack.time_entries;
drop policy if exists refs_select on timetrack.external_refs;
drop policy if exists refs_insert on timetrack.external_refs;
drop policy if exists refs_delete on timetrack.external_refs;

delete from timetrack.time_entries;  -- respaldadas arriba
alter table timetrack.time_entries drop column project_id;
alter table timetrack.time_entries
    add column project_id text not null references public.projects (id) on delete cascade,
    add column integration_id text references public.integrations (id) on delete set null;
create index time_entries_project_started_idx on timetrack.time_entries (project_id, started_at desc);
create index time_entries_integration_idx on timetrack.time_entries (integration_id) where integration_id is not null;

-- La interfaz manda: si se indica, el proyecto es el de la interfaz.
create or replace function timetrack.time_entries_integration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_project text;
begin
    if new.integration_id is not null then
        select project_id into v_project from public.integrations where id = new.integration_id;
        if v_project is null then
            raise exception 'integration not found' using errcode = '23503';
        end if;
        new.project_id := v_project;
    end if;
    return new;
end;
$$;
revoke all on function timetrack.time_entries_integration() from public, anon, authenticated;
create trigger time_entries_integration
    before insert or update on timetrack.time_entries
    for each row execute function timetrack.time_entries_integration();

-- Proyectos propios de Timetrack y el puente provisional: ya no hacen falta.
drop function if exists timetrack.hub_project_for(text);
drop table if exists timetrack.member_links;
drop table if exists timetrack.project_members cascade;
drop table if exists timetrack.projects cascade;
drop function if exists timetrack_private.add_owner_membership();
drop function if exists timetrack_private.is_member(uuid);
drop function if exists timetrack_private.is_owner(uuid);
drop function if exists timetrack_private.is_active_member(uuid);
drop function if exists timetrack_private.hub_color(text);

create or replace function timetrack_private.can_see_entry(p_entry uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from timetrack.time_entries e
        where e.id = p_entry and (e.user_id = (select auth.uid()) or core_private.is_lead())
    );
$$;

-- Horas: cada quien las suyas; el líder ve las de todo el equipo.
create policy entries_select on timetrack.time_entries for select to authenticated
    using (user_id = (select auth.uid()) or core_private.is_lead());
create policy entries_insert on timetrack.time_entries for insert to authenticated
    with check (user_id = (select auth.uid()) and core_private.is_team());
create policy entries_update on timetrack.time_entries for update to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()) and core_private.is_team());
create policy entries_delete on timetrack.time_entries for delete to authenticated
    using (user_id = (select auth.uid()));

create policy refs_select on timetrack.external_refs for select to authenticated
    using (timetrack_private.can_see_entry(time_entry_id));
create policy refs_insert on timetrack.external_refs for insert to authenticated
    with check (timetrack_private.owns_entry(time_entry_id));
create policy refs_delete on timetrack.external_refs for delete to authenticated
    using (timetrack_private.owns_entry(time_entry_id));

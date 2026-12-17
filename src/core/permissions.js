// Reglas de acceso en el navegador. Son un espejo de las políticas RLS de la
// base (supabase/migrations/*_suite_foundation.sql): sirven para ocultar
// botones y avisar antes de intentar algo que la base va a rechazar. La
// seguridad real está en la base.

export const ROLES = {
  lead: { label: 'Líder', description: 'Ve y edita todo; ve las horas del equipo.' },
  consultant: { label: 'Consultor/a', description: 'Ve el trabajo del equipo y edita lo suyo.' },
}

/** Construye las comprobaciones de permisos para un perfil. */
export function makePermissions(profile) {
  const isLead = profile?.access_role === 'lead'
  const me = profile?.member_id ?? null
  return {
    isLead,
    memberId: me,
    /** Gestión de equipo, roles y proyectos. */
    manageTeam: isLead,
    manageProjects: isLead,
    deleteIntegrations: isLead,
    /** ¿Puede editar esta interfaz? (líder, responsable o con horas asignadas) */
    editIntegration: (integration, allocations = []) =>
      isLead ||
      (integration?.ownerId && integration.ownerId === me) ||
      allocations.some((a) => a.integrationId === integration?.id && a.memberId === me),
    /** ¿Puede tocar la carga semanal de este integrante? */
    editAllocationsOf: (memberId) => isLead || memberId === me,
    seeTeamHours: isLead,
  }
}

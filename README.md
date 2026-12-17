# novaFlow

**by Weinnova · Carga de trabajo y registro de horas**

Sistema del área de Integraciones SAP. Tiene un solo inicio de sesión y dos módulos que comparten los mismos datos:

| Módulo | Vistas | Qué hace |
|---|---|---|
| **Carga de trabajo** | Dashboard, Tablero, Mi Semana, Proyectos, Equipo | Cargabilidad semanal (horas planificadas por interfaz), tablero de interfaces SAP por etapa, bloqueos, riesgo y equipo. |
| **Registro de horas** | Registro, Reportes | Temporizador sobre las interfaces planificadas, horas reales frente a planificadas, vínculos a tickets o tareas de otros sistemas y exportación a CSV. |

Cada módulo es una pieza independiente con un **manifiesto**, así que un ERP propio puede montarlos sin este sistema. Ver [docs/MODULOS.md](docs/MODULOS.md).

## Ejecutar

```bash
cp .env.example .env.local   # completa URL y clave publicable de Supabase
npm install
npm run dev                  # http://localhost:5173
npm run build                # build de producción en dist/
```

## Acceso y roles

- Se entra con correo y contraseña de **Supabase Auth**.
- Cada cuenta se vincula a un **integrante** (`public.members.user_id`). El rol de acceso vive en el integrante (`members.access_role`), no en datos que el usuario pueda editar.

| Rol | Puede |
|---|---|
| **Líder** | Ver y editar todo, gestionar equipo, roles y proyectos, y ver las horas de todo el equipo. |
| **Consultor/a** | Ver el trabajo del equipo. Cargar sus propias horas planificadas, crear interfaces a su nombre y editar aquellas en las que trabaja. Registrar y ver solo sus horas. |

**Dar acceso a una persona:**

1. Crea su usuario en Supabase (*Authentication → Users → Add user*).
2. En **Equipo**, escribe ese mismo correo en su ficha y elige su rol.
3. La primera vez que entre, la función `public.suite_profile()` la vincula sola con su integrante.

Siempre debe quedar al menos un líder con cuenta: la base lo impide.

La seguridad está en la base de datos (políticas RLS). La app solo oculta botones y avisa antes de intentar algo que la base rechazaría ([src/core/permissions.js](src/core/permissions.js)).

## Arquitectura

```
src/
├── App.jsx                 # Aplicación independiente: login + menú + módulos
├── core/                   # Común a todos los módulos (lo que un ERP proveería)
│   ├── supabase.js         # Cliente único con la sesión
│   ├── SuiteContext.jsx    # Contexto para los módulos: sesión, perfil, permisos, navegación
│   ├── permissions.js      # Reglas por rol (espejo de RLS)
│   ├── auth/               # Login, elegir contraseña, cuenta sin acceso
│   ├── shell/Shell.jsx     # Barra lateral, barra superior y barra móvil a partir de los manifiestos
│   ├── ui/Primitives.jsx   # Modal, Field, Toggle, barras…
│   ├── toast.jsx           # Avisos
│   └── brand/, lib/        # Marca, tema claro/oscuro, preferencias
└── modules/
    ├── index.js            # Registro de módulos
    ├── workload/           # Carga de trabajo
    └── timetrack/          # Registro de horas
```

## Base de datos (Supabase)

| Esquema | Contenido |
|---|---|
| `public` | `members`, `projects`, `integrations`, `allocations`, `comments` (Carga de trabajo). |
| `timetrack` | `time_entries` y `external_refs` (Registro de horas). Las horas apuntan a `public.projects` e `integrations`. |
| `core_private`, `timetrack_private` | Funciones auxiliares de permisos. No están expuestas por la API. |

- Las migraciones están en [supabase/migrations](supabase/migrations), en orden.
- En *Project Settings → Data API → Exposed schemas* deben estar `public` y `timetrack`.
- Reglas que aplica la base:
  - No se cruzan registros de una misma persona.
  - Cada persona tiene un solo temporizador en marcha.
  - La duración la calcula la base y no se aceptan horas futuras.
  - Si un registro indica la interfaz, su proyecto es siempre el de esa interfaz.

## Publicación

- Cada push a `main` publica la app en GitHub Pages ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)).
- Variables del repositorio, en *Settings → Secrets and variables → Actions → Variables*: `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
- En Supabase, *Authentication → URL Configuration*: añade la URL de Pages en **Redirect URLs**, para que funcionen los enlaces de invitación y de recuperar contraseña.

## Pendiente

- Invitar personas desde la app (necesita una Edge Function con permisos de administrador).
- API y webhooks para la tiquera y el gestor de tareas (Supabase Edge Functions).
- Adjuntos PDF compartidos: hoy se guardan solo en el navegador de quien los adjunta.

# Módulos y cómo montarlos en un ERP

Un módulo es una carpeta en `src/modules/<id>/` que exporta un **manifiesto**:

```js
export const timetrackModule = {
  id: 'timetrack',                 // único; se usa en la URL: #/timetrack/registro
  label: 'Registro de horas',      // nombre en el menú
  icon: Timer,                     // componente de icono (lucide-react)
  description: '…',
  Provider,                        // opcional: estado del módulo (envuelve todas sus vistas)
  Toolbar,                         // opcional: controles en la barra superior (p. ej. selector de semana)
  SidebarStatus,                   // opcional: tarjeta al pie del menú (p. ej. estado de guardado)
  defaultView: (can) => 'registro',// opcional: vista inicial según permisos
  views: [
    { id: 'registro', label: 'Registro', title: '…', subtitle: '…', icon: Clock3, component: RegistroView, leadOnly: false },
  ],
}
```

## Qué recibe un módulo

Las vistas no reciben props. Todo lo que necesitan del sistema lo leen con `useSuite()` ([src/core/SuiteContext.jsx](../src/core/SuiteContext.jsx)):

| Campo | Contenido |
|---|---|
| `supabase` | Cliente con la sesión del usuario. |
| `session` | Sesión de Supabase Auth. |
| `profile` | `{ member_id, name, access_role, email }`. |
| `can` | Permisos por rol ([src/core/permissions.js](../src/core/permissions.js)). |
| `navigate(moduleId, viewId)` | Ir a otra vista, del mismo módulo o de otro. |
| `signOut()` | Cerrar sesión. |

Además, los avisos se lanzan con `useToast()` y la UI común está en `src/core/ui`.

## Montarlos en un ERP propio (React)

1. Copia `src/core` y las carpetas de los módulos, o publícalos como paquete.
2. En el ERP, provee el contexto con los datos de su propia sesión:

```jsx
import { SuiteContext } from './core/SuiteContext'
import { makePermissions } from './core/permissions'
import { ToastProvider } from './core/toast'
import { timetrackModule } from './modules/timetrack'

const suite = {
  supabase, session, profile,               // los del ERP
  can: makePermissions(profile),
  signOut, navigate: (mod, view) => erpRouter.go(`/${mod}/${view}`),
}

<ToastProvider>
  <SuiteContext.Provider value={suite}>
    <timetrackModule.Provider>
      {/* el router del ERP elige la vista */}
      <RegistroView />
    </timetrackModule.Provider>
  </SuiteContext.Provider>
</ToastProvider>
```

3. Usa el `label`, el `icon` y las `views` de cada manifiesto para construir el menú del ERP.

Los módulos no dependen entre sí. Registro de horas lee de la base de datos los proyectos, interfaces y asignaciones de Carga de trabajo, no del código de ese módulo. Por eso cada uno puede montarse por separado.

## Añadir un módulo nuevo

1. Crea `src/modules/<id>/index.jsx` con su manifiesto.
2. Regístralo en [src/modules/index.js](../src/modules/index.js).
3. Si guarda datos, crea su propio esquema en Supabase con RLS basada en `core_private.is_team()` / `is_lead()` / `my_member_id()`.

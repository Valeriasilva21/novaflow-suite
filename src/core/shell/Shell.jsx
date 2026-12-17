import { Fragment } from 'react'
import { LogOut, Moon, Sun } from 'lucide-react'
import { Brand, LogoMark, Wordmark } from '../brand/Logo'
import { ROLES } from '../permissions'
import { useSuite } from '../SuiteContext'
import { useTheme } from '../lib/useTheme'

/** Vistas de un módulo que este perfil puede ver. */
export const visibleViews = (mod, can) => mod.views.filter((v) => !v.leadOnly || can.isLead)

function ThemeToggle() {
  const [theme, toggle] = useTheme()
  const dark = theme === 'dark'
  return (
    <button
      type="button"
      onClick={toggle}
      role="switch"
      aria-checked={dark}
      aria-label={dark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
      title={dark ? 'Tema claro' : 'Tema oscuro'}
      className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-edge/80 bg-white/55 text-slate-700 shadow-sm backdrop-blur-xl transition hover:bg-white/90 hover:text-blue-600"
    >
      <Sun className={`absolute h-[18px] w-[18px] transition-all duration-300 ${dark ? 'rotate-90 scale-0 opacity-0' : 'scale-100 opacity-100'}`} />
      <Moon className={`absolute h-[18px] w-[18px] transition-all duration-300 ${dark ? 'scale-100 opacity-100' : '-rotate-90 scale-0 opacity-0'}`} />
    </button>
  )
}

function UserCard() {
  const { profile, signOut } = useSuite()
  const name = profile?.name || profile?.email || ''
  return (
    <div className="flex items-center gap-3 rounded-xl border border-edge/80 bg-white/60 p-2.5 backdrop-blur">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-sm font-bold text-snow" aria-hidden="true">
        {name.slice(0, 1).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[13px] font-semibold text-slate-900" title={name}>{name}</p>
        <p className="truncate text-[11px] text-slate-600" title={profile?.email}>
          {ROLES[profile?.access_role]?.label ?? ''} · {profile?.email}
        </p>
      </div>
      <button onClick={signOut} className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-900" title="Cerrar sesión" aria-label="Cerrar sesión">
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  )
}

function Sidebar({ modules, current }) {
  const { can, navigate } = useSuite()
  return (
    <aside className="glass fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r px-3 pb-4 pt-6 lg:flex">
      <div className="px-2"><Brand /></div>
      <nav className="mt-6 flex-1 space-y-5 overflow-y-auto" aria-label="Módulos">
        {modules.map((mod) => (
          <div key={mod.id}>
            <p className="mb-1 flex items-center gap-1.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <mod.icon className="h-3.5 w-3.5" aria-hidden="true" /> {mod.label}
            </p>
            <ul className="space-y-0.5">
              {visibleViews(mod, can).map(({ id, label, icon: Icon }) => {
                const active = current.module.id === mod.id && current.view.id === id
                return (
                  <li key={id}>
                    <a
                      href={`#/${mod.id}/${id}`}
                      onClick={(e) => { e.preventDefault(); navigate(mod.id, id) }}
                      aria-current={active ? 'page' : undefined}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[14px] transition ${
                        active ? 'bg-white/80 font-semibold text-blue-700 shadow-sm ring-1 ring-edge' : 'font-medium text-slate-700 hover:bg-white/50'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px] text-blue-600" strokeWidth={active ? 2.25 : 1.9} aria-hidden="true" />
                      {label}
                    </a>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="space-y-2 pt-3">
        {modules.map((mod) => mod.SidebarStatus && <mod.SidebarStatus key={mod.id} />)}
        <UserCard />
      </div>
    </aside>
  )
}

/** Barra inferior en móvil: selector de módulo + vistas del módulo actual. */
function TabBar({ modules, current }) {
  const { can, navigate } = useSuite()
  const views = visibleViews(current.module, can)
  return (
    <nav className="glass fixed inset-x-0 bottom-0 z-30 border-t border-edge/70 pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Vistas">
      <div className="flex gap-1 overflow-x-auto px-2 pt-1.5">
        {modules.map((mod) => (
          <button
            key={mod.id}
            onClick={() => navigate(mod.id)}
            className={`flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              mod.id === current.module.id ? 'bg-blue-600 text-snow' : 'bg-white/60 text-slate-700'
            }`}
          >
            <mod.icon className="h-3 w-3" aria-hidden="true" /> {mod.label}
          </button>
        ))}
      </div>
      <div className="flex">
        {views.map(({ id, label, icon: Icon }) => {
          const active = current.view.id === id
          return (
            <button
              key={id}
              onClick={() => navigate(current.module.id, id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center gap-0.5 pb-1.5 pt-1.5 text-[10px] font-medium ${active ? 'text-blue-600' : 'text-slate-600'}`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.7} aria-hidden="true" />
              {label}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

function Topbar({ current }) {
  const { module: mod, view } = current
  const Toolbar = view.Toolbar ?? mod.Toolbar
  const { signOut } = useSuite()
  return (
    <header className="glass sticky top-0 z-20 border-b">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-end justify-between gap-3 px-4 pb-3 pt-4 sm:px-6 lg:px-10 lg:pt-6">
        <div className="min-w-0">
          <p className="mb-0.5 flex items-center gap-1.5 text-[13px] font-medium text-slate-600">
            <span className="flex items-center gap-1.5 lg:hidden"><LogoMark size={20} /> <Wordmark className="text-[14px]" /> <span className="text-slate-400">·</span></span>
            {mod.label}
          </p>
          <h1 className="text-[28px] font-bold leading-tight text-slate-900 sm:text-[34px]">{view.title ?? view.label}</h1>
          {view.subtitle && <p className="hidden text-[15px] text-slate-600 sm:block">{view.subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          {Toolbar && <Toolbar />}
          <ThemeToggle />
          <button onClick={signOut} className="btn-ghost lg:hidden" aria-label="Cerrar sesión"><LogOut className="h-4 w-4" /></button>
        </div>
      </div>
    </header>
  )
}

/** Proveedores de todos los módulos, anidados (cada módulo mantiene su estado al cambiar de vista). */
export function ModuleProviders({ modules, children }) {
  return modules.reduceRight((acc, mod) => (mod.Provider ? <mod.Provider>{acc}</mod.Provider> : <Fragment>{acc}</Fragment>), children)
}

export default function Shell({ modules, current }) {
  const View = current.view.component
  return (
    <div className="relative min-h-screen">
      <Sidebar modules={modules} current={current} />
      <div className="lg:pl-64">
        <Topbar current={current} />
        <main className="mx-auto max-w-[1600px] px-4 pb-36 pt-6 sm:px-6 lg:px-10 lg:pb-10">
          <View />
        </main>
      </div>
      <TabBar modules={modules} current={current} />
    </div>
  )
}

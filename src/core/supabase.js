import { createClient } from '@supabase/supabase-js'

// Un único cliente para todo el sistema (todos los módulos comparten la sesión).
// Se configura en .env.local (desarrollo) o como variables del repositorio en GitHub.
// La clave publicable es pública por diseño: el acceso lo controlan las políticas RLS.
const env = import.meta.env ?? {}
const url = env.VITE_SUPABASE_URL
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(url && key)

export const supabase = isSupabaseConfigured
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null

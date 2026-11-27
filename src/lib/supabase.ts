import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string

// URL i clau publishable: públiques per disseny (la seguretat és a la BD: RLS + RPC).
// Formador: sessió d'Auth persistent. Alumne: no crea mai sessió, només crida RPC.
export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false, // l'accés és amb codi de 6 xifres; el hash és de HashRouter
    storageKey: 'cpm.formador',
  },
})

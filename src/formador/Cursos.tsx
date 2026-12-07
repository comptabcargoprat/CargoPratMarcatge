import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './Auth'

export type Curs = { id: string; nom: string; any_academic: string; hora_inici: string; hora_fi: string; actiu: boolean }
type Ctx = {
  cursos: Curs[]
  carregat: boolean
  error: string
  cursId: string
  setCursId: (id: string) => void
  curs: Curs | null
  recarrega: () => Promise<void>
}
const CursCtx = createContext<Ctx | null>(null)
export function useCursos(): Ctx {
  const c = useContext(CursCtx)
  if (!c) throw new Error('useCursos fora de CursosProvider')
  return c
}

const CLAU = 'cpm.curs'

// Curs actiu: es recorda per formador (localStorage) i en tornar a entrar es recupera l'últim triat.
// Compartit per tota la consola: capçalera, pantalles i cerca.
export function CursosProvider({ children }: { children: ReactNode }) {
  const [cursos, setCursos] = useState<Curs[]>([])
  const [carregat, setCarregat] = useState(false)
  const [error, setError] = useState('')
  const { formador } = useAuth()
  const clau = `${CLAU}.${formador?.id ?? 'anon'}`
  const [cursId, setCursIdEstat] = useState(() => {
    try {
      return localStorage.getItem(clau) ?? localStorage.getItem(CLAU) ?? ''
    } catch {
      return ''
    }
  })

  const recarrega = useCallback(async () => {
    const { data, error: e } = await supabase
      .from('cursos')
      .select('id,nom,any_academic,hora_inici,hora_fi,actiu')
      .order('nom')
    if (e) setError(e.message)
    else {
      setError('')
      setCursos(data as Curs[])
    }
    setCarregat(true)
  }, [])

  useEffect(() => {
    void recarrega()
  }, [recarrega])

  const setCursId = useCallback((id: string) => {
    setCursIdEstat(id)
    try {
      localStorage.setItem(clau, id)
    } catch {
      /* mode privat: no es recorda */
    }
  }, [clau])

  // Si el curs desat no existeix, triem el primer actiu
  const efectiu = useMemo(() => {
    if (cursos.some((c) => c.id === cursId)) return cursId
    return (cursos.find((c) => c.actiu) ?? cursos[0])?.id ?? ''
  }, [cursos, cursId])

  const valor = useMemo<Ctx>(
    () => ({ cursos, carregat, error, cursId: efectiu, setCursId, curs: cursos.find((c) => c.id === efectiu) ?? null, recarrega }),
    [cursos, carregat, error, efectiu, setCursId, recarrega],
  )
  return <CursCtx.Provider value={valor}>{children}</CursCtx.Provider>
}

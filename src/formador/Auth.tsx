import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { rpcFormador } from '../lib/api'

export type Formador = { id: string; nom: string; email: string; rol: 'admin' | 'formador' }
type Fase = 'carregant' | 'anonim' | 'dins'

type Ctx = {
  fase: Fase
  formador: Formador | null
  /** Missatge per mostrar al login (inactivitat, correu no autoritzat). */
  avis: string
  entra: () => Promise<boolean>
  surt: (avis?: string) => Promise<void>
  esAdmin: boolean
}

const AuthCtx = createContext<Ctx | null>(null)
export function useAuth(): Ctx {
  const c = useContext(AuthCtx)
  if (!c) throw new Error('useAuth fora d\'AuthProvider')
  return c
}

const INACTIVITAT_MS = 60 * 60 * 1000 // DEC-46
const EVENTS = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const

export function AuthProvider({ children, textInactivitat, textNoAutoritzat }: { children: ReactNode; textInactivitat: string; textNoAutoritzat: string }) {
  const [fase, setFase] = useState<Fase>('carregant')
  const [formador, setFormador] = useState<Formador | null>(null)
  const [avis, setAvis] = useState('')
  const ultim = useRef(Date.now())

  const carregaFormador = useCallback(async (): Promise<boolean> => {
    try {
      const f = await rpcFormador<Formador>('f_sessio')
      setFormador(f)
      setFase('dins')
      return true
    } catch {
      // Sessió d'Auth vàlida però sense accés de formador (correu fora de llista o inactiu)
      await supabase.auth.signOut()
      setFormador(null)
      setAvis(textNoAutoritzat)
      setFase('anonim')
      return false
    }
  }, [textNoAutoritzat])

  const surt = useCallback(async (msg = '') => {
    await supabase.auth.signOut()
    setFormador(null)
    setAvis(msg)
    setFase('anonim')
  }, [])

  // Sessió existent en obrir l'app
  useEffect(() => {
    let viu = true
    supabase.auth.getSession().then(({ data }) => {
      if (!viu) return
      if (data.session) void carregaFormador()
      else setFase('anonim')
    })
    return () => {
      viu = false
    }
  }, [carregaFormador])

  // Tancament automàtic als 60 min sense activitat
  useEffect(() => {
    if (fase !== 'dins') return
    ultim.current = Date.now()
    const marca = () => {
      ultim.current = Date.now()
    }
    EVENTS.forEach((e) => window.addEventListener(e, marca, { passive: true }))
    const id = window.setInterval(() => {
      if (Date.now() - ultim.current > INACTIVITAT_MS) void surt(textInactivitat)
    }, 30_000)
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, marca))
      window.clearInterval(id)
    }
  }, [fase, surt, textInactivitat])

  const valor = useMemo<Ctx>(
    () => ({ fase, formador, avis, entra: carregaFormador, surt, esAdmin: formador?.rol === 'admin' }),
    [fase, formador, avis, carregaFormador, surt],
  )
  return <AuthCtx.Provider value={valor}>{children}</AuthCtx.Provider>
}

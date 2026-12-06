import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { rpcFormador } from '../lib/api'
import { supabase } from '../lib/supabase'

// TEMA-NOU · Números del menú lateral (estètica «guia»). Es refresquen en navegar i cada minut.
export type Comptadors = { alumnes: number | null; senseSortida: number | null; avisos: number | null }

export function useComptadors(): Comptadors {
  const { pathname } = useLocation()
  const [c, setC] = useState<Comptadors>({ alumnes: null, senseSortida: null, avisos: null })
  useEffect(() => {
    let viu = true
    const carrega = async () => {
      const [a, s, v] = await Promise.allSettled([
        supabase.from('alumnes').select('id', { count: 'exact', head: true }).eq('estat', 'actiu'),
        rpcFormador<unknown[]>('f_sense_sortida', { p_curs: null }),
        supabase.from('avisos').select('id', { count: 'exact', head: true }).eq('estat', 'nou'),
      ])
      if (!viu) return
      setC({
        alumnes: a.status === 'fulfilled' && !a.value.error ? a.value.count ?? null : null,
        senseSortida: s.status === 'fulfilled' && Array.isArray(s.value) ? s.value.length : null,
        avisos: v.status === 'fulfilled' && !v.value.error ? v.value.count ?? null : null,
      })
    }
    void carrega()
    const t = window.setInterval(() => void carrega(), 60_000)
    return () => { viu = false; window.clearInterval(t) }
  }, [pathname])
  return c
}

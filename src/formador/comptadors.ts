import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { rpcFormador } from '../lib/api'
import { supabase } from '../lib/supabase'

export type PendentsCurs = { cursId: string; avisos: number; incidencies: number }
export type Comptadors = {
  /** Del curs actiu (menú lateral). Sense curs actiu, de tots. */
  alumnes: number | null
  incidencies: number | null
  avisos: number | null
  /** Tots els cursos (campana de la capçalera). */
  avisosGlobals: number | null
  /** Avisos i incidències pendents als cursos que NO són l'actiu (bàner de la barra superior). */
  altres: PendentsCurs[]
}

const BUIT: Comptadors = { alumnes: null, incidencies: null, avisos: null, avisosGlobals: null, altres: [] }

type AlumneCurs = { id: string; curs_id: string | null; estat: string }
type Inc = { curs_id: string | null }

/**
 * Comptadors del menú: de cada curs, no genèrics. El menú mostra els del curs actiu i un bàner avisa
 * d'allò que hi ha pendent a la resta (DEC-132). Es carreguen amb tres consultes i es reparteixen al client.
 */
export function useComptadors(cursActiu: string): Comptadors {
  const { pathname } = useLocation()
  const [c, setC] = useState<Comptadors>(BUIT)
  useEffect(() => {
    let viu = true
    const carrega = async () => {
      const [al, av, inc] = await Promise.allSettled([
        supabase.from('alumnes').select('id,curs_id,estat'),
        supabase.from('avisos').select('alumne_id').eq('estat', 'nou'),
        rpcFormador<Inc[]>('f_incidencies', { p_curs: null }),
      ])
      if (!viu) return
      const alumnes = al.status === 'fulfilled' && !al.value.error ? (al.value.data as AlumneCurs[]) : null
      const cursDe = new Map((alumnes ?? []).map((a) => [a.id, a.curs_id]))
      const avisos = av.status === 'fulfilled' && !av.value.error ? (av.value.data as { alumne_id: string }[]) : null
      const incidencies = inc.status === 'fulfilled' && Array.isArray(inc.value) ? inc.value : null

      const perCurs = new Map<string, PendentsCurs>()
      const mou = (id: string | null) => {
        if (!id) return null
        let p = perCurs.get(id)
        if (!p) { p = { cursId: id, avisos: 0, incidencies: 0 }; perCurs.set(id, p) }
        return p
      }
      for (const a of avisos ?? []) { const p = mou(cursDe.get(a.alumne_id) ?? null); if (p) p.avisos++ }
      for (const i of incidencies ?? []) { const p = mou(i.curs_id); if (p) p.incidencies++ }

      const delCurs = (cursId: string, f: (x: PendentsCurs) => number) => (cursActiu ? perCurs.get(cursId) ? f(perCurs.get(cursId)!) : 0 : [...perCurs.values()].reduce((s, x) => s + f(x), 0))
      setC({
        alumnes: alumnes ? alumnes.filter((a) => a.estat === 'actiu' && (!cursActiu || a.curs_id === cursActiu)).length : null,
        avisos: avisos ? delCurs(cursActiu, (x) => x.avisos) : null,
        incidencies: incidencies ? delCurs(cursActiu, (x) => x.incidencies) : null,
        avisosGlobals: avisos ? avisos.length : null,
        altres: cursActiu ? [...perCurs.values()].filter((x) => x.cursId !== cursActiu && (x.avisos > 0 || x.incidencies > 0)) : [],
      })
    }
    void carrega()
    const t = window.setInterval(() => void carrega(), 60_000)
    return () => { viu = false; window.clearInterval(t) }
  }, [pathname, cursActiu])
  return c
}

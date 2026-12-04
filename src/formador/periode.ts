import { avuiIso, diesDelMes, iso, parteData } from '../lib/dates'

export type Preset = 'curs' | 'mes' | 'mesAnt' | 'mida'

/** Primer i últim dia d'un mes (any, mes 1-12). */
const mesDe = (a: number, m: number) => ({ des: iso(a, m, 1), fins: iso(a, m, diesDelMes(a, m)) })

export function periodeDe(p: Preset, des: string, fins: string): { des: string | null; fins: string | null } {
  if (p === 'curs') return { des: null, fins: null }
  const { a, m } = parteData(avuiIso())
  if (p === 'mes') return mesDe(a, m)
  if (p === 'mesAnt') return m === 1 ? mesDe(a - 1, 12) : mesDe(a, m - 1)
  return { des: des || null, fins: fins || null }
}


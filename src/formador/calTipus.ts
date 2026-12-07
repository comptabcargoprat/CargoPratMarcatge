import type { To } from '../ui/Badge'
import { CATEGORIA_TIPUS, COLOR_DEFECTE, type Categoria, type Color } from './paleta'

export type { Color } from './paleta'
export type Periode = { id: string; curs_id: string; nom: string; data_inici: string; data_fi: string; dies_setmana: number[]; hora_inici: string | null; hora_fi: string | null; color: Color | null; mostra_nom: boolean }
export type Festiu = { curs_id: string; data: string; nom: string; tipus: 'festiu' | 'no_lectiu'; color: Color | null; mostra_nom: boolean }
export type Excepcio = { curs_id: string; data: string; tipus: 'horari_especial' | 'lectiu_extra'; hora_inici: string | null; hora_fi: string | null; motiu: string | null; color: Color | null; mostra_nom: boolean }
export type DiaMes = { dia: string; lectiu: boolean; tipus: string; motiu: string | null; hora_inici: string | null; hora_fi: string | null; minuts_esperats: number }

export const COLS_PERIODE = 'id,curs_id,nom,data_inici,data_fi,dies_setmana,hora_inici,hora_fi,color,mostra_nom'
export const COLS_FESTIU = 'curs_id,data,nom,tipus,color,mostra_nom'
export const COLS_EXCEPCIO = 'curs_id,data,tipus,hora_inici,hora_fi,motiu,color,mostra_nom'

/** To de les insígnies de tipus de dia (no és el color del calendari: això surt de paleta.ts). */
export const TO_TIPUS: Record<string, To> = {
  lectiu: 'ok', festiu: 'er', no_lectiu: 'pe', horari_especial: 'av', lectiu_extra: 'in',
  cap_de_setmana: 'ne', fora_periode: 'ne', sense_calendari: 'ne',
}
export const ESPECIAL = new Set(['festiu', 'no_lectiu', 'horari_especial', 'lectiu_extra'])

/** Missatge d'error de l'API en català; els errors de Postgres sense traduir es mostren genèrics. */
export const missatge = (e: unknown, generic: string) => {
  const m = (e as Error)?.message ?? ''
  return m && !/violates|constraint|syntax|relation|column/i.test(m) ? m : generic
}

/** Com es pinta un dia del calendari: color de la paleta (el triat o el de la categoria) i nom opcional (període, festiu o motiu).
 *  Els dies sense calendari (cap de setmana, fora de període) no porten color. */
export function presentacio(d: DiaMes, periodes: Periode[], festius: Festiu[], excepcions: Excepcio[]): { color: Color | null; categoria: Categoria | null; nom: string } {
  const categoria = CATEGORIA_TIPUS[d.tipus] ?? null
  const defecte = COLOR_DEFECTE[d.tipus] ?? null
  if (d.tipus === 'festiu' || d.tipus === 'no_lectiu') {
    const f = festius.find((x) => x.data === d.dia)
    return { color: f?.color ?? defecte, categoria, nom: f?.mostra_nom ? f.nom : '' }
  }
  if (d.tipus === 'horari_especial' || d.tipus === 'lectiu_extra') {
    const x = excepcions.find((y) => y.data === d.dia)
    return { color: x?.color ?? defecte, categoria, nom: x?.mostra_nom ? (x.motiu ?? '') : '' }
  }
  if (d.tipus === 'lectiu') {
    const dow = new Date(`${d.dia}T00:00:00Z`).getUTCDay() || 7
    const p = periodes.find((q) => d.dia >= q.data_inici && d.dia <= q.data_fi && q.dies_setmana.includes(dow))
    return { color: p?.color ?? defecte, categoria, nom: p?.mostra_nom ? p.nom : '' }
  }
  return { color: null, categoria: null, nom: '' }
}

import type { To } from '../ui/Badge'

export type Periode = { id: string; curs_id: string; nom: string; data_inici: string; data_fi: string; dies_setmana: number[]; hora_inici: string | null; hora_fi: string | null }
export type Festiu = { curs_id: string; data: string; nom: string; tipus: 'festiu' | 'no_lectiu' }
export type Excepcio = { curs_id: string; data: string; tipus: 'horari_especial' | 'lectiu_extra'; hora_inici: string | null; hora_fi: string | null; motiu: string | null }
export type DiaMes = { dia: string; lectiu: boolean; tipus: string; motiu: string | null; hora_inici: string | null; hora_fi: string | null; minuts_esperats: number }

export const COLS_PERIODE = 'id,curs_id,nom,data_inici,data_fi,dies_setmana,hora_inici,hora_fi'
export const COLS_FESTIU = 'curs_id,data,nom,tipus'
export const COLS_EXCEPCIO = 'curs_id,data,tipus,hora_inici,hora_fi,motiu'

/** To de cada tipus de dia: festiu = rosa, no lectiu = porpra, especial = ambre, extra = cel, lectiu = verd. */
export const TO_TIPUS: Record<string, To> = {
  lectiu: 'ok', festiu: 'er', no_lectiu: 'pe', horari_especial: 'av', lectiu_extra: 'in',
  cap_de_setmana: 'ne', fora_periode: 'ne', sense_calendari: 'ne',
}
export const CLASSES_TO: Record<To, string> = {
  ok: 'bg-ok-bg text-ok-fg border-ok-vora',
  av: 'bg-av-bg text-av-fg border-av-vora',
  er: 'bg-er-bg text-er-fg border-er-vora',
  pe: 'bg-pe-bg text-pe-fg border-pe-vora',
  in: 'bg-in-bg text-in-fg border-in-vora',
  ne: 'bg-ne-bg text-ne-fg border-ne-vora',
}
export const ESPECIAL = new Set(['festiu', 'no_lectiu', 'horari_especial', 'lectiu_extra'])

/** Missatge d'error de l'API en català; els errors de Postgres sense traduir es mostren genèrics. */
export const missatge = (e: unknown, generic: string) => {
  const m = (e as Error)?.message ?? ''
  return m && !/violates|constraint|syntax|relation|column/i.test(m) ? m : generic
}

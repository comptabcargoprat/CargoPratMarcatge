import type { AuthAlumne } from '../lib/api'

export type Marca = { tipus: 'ENTRADA' | 'SORTIDA'; hora: string }
export type Estat = {
  canal: 'mobil' | 'pc'
  alumne: { nom: string; curs: string | null; baixa?: boolean }
  avui: { dia: string; lectiu: boolean; tipus: string; motiu: string; hora_inici: string | null; hora_fi: string | null }
  marques_avui: Marca[]
  dins: boolean
  accio_seguent: 'ENTRADA' | 'SORTIDA'
  sense_sortida_dies: string[]
  codi_dia_requerit: boolean
  mode_xarxa: string
  a_la_xarxa: boolean | null
  hora_servidor: string
}

export type Vista = 'menu' | 'avis' | 'historial' | 'avisos'
export type PreAvis = { categoria?: string; marca?: 'ENTRADA' | 'SORTIDA' }

/** Codis que volen dir «ja no tens accés»: cal tornar a resoldre l'entrada. */
export const CODIS_PERDUT = ['QR_CADUCAT', 'NO_VINCULAT', 'AUTH', 'CREDENCIALS', 'BLOQUEJAT', 'BAIXA_SENSE_ACCES']

export type CtxSessio = { auth: AuthAlumne; onPerdut: (codi: string, missatge: string) => void }

/** Suma dies a una data ISO (YYYY-MM-DD) sense passar per zones horàries. */
export function sumaDies(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

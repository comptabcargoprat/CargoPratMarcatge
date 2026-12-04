import { supabase } from './supabase'
import { ca } from '../i18n/ca'

/** Resposta de les RPC d'alumne: mai excepció de negoci. */
export type RespostaAlumne<T = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; codi: string; missatge: string }

export type AuthAlumne =
  | { canal: 'mobil'; token: string; dispositiu: string }
  | { canal: 'pc'; token: string; alias: string; pin: string; equip?: string }

export async function rpcAlumne<T = Record<string, unknown>>(
  nom: string,
  args: Record<string, unknown> = {},
): Promise<RespostaAlumne<T>> {
  const { data, error } = await supabase.rpc(nom, args)
  if (error || data == null) {
    return { ok: false, codi: 'XARXA', missatge: ca.comu.errorXarxa }
  }
  return data as RespostaAlumne<T>
}

/** RPC de formador: llancen excepció P0001 amb el missatge ja en català. */
export async function rpcFormador<T = unknown>(nom: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(nom, args)
  if (error) throw new Error(error.message || ca.comu.errorGeneric)
  return data as T
}

export type ConfigPublica = {
  nom_centre: string
  any_academic: string
  codi_dia_actiu: boolean
  avis_max_caracters: number
  avis_dies_enrere: number
  avis_dies_endavant: number
}
export const configPublica = () => rpcFormador<ConfigPublica>('config_publica')

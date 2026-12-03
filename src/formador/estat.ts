import { useCallback, useState } from 'react'
import { useAuth } from './Auth'

/**
 * Estat de pantalla que sobreviu als canvis de menú: filtres, pestanyes, mes triat…
 * 'sessio' (per defecte) es conserva mentre la pestanya del navegador és oberta;
 * 'local' es recorda també entre sessions (per ex. l'últim curs triat). Sempre per formador.
 */
export function useEstat<T>(clau: string, inicial: T, magatzem: 'sessio' | 'local' = 'sessio'): [T, (v: T) => void] {
  const { formador } = useAuth()
  const k = `cpm.estat.${formador?.id ?? 'anon'}.${clau}`
  const [v, setV] = useState<T>(() => {
    try {
      const r = (magatzem === 'local' ? localStorage : sessionStorage).getItem(k)
      return r === null ? inicial : (JSON.parse(r) as T)
    } catch {
      return inicial
    }
  })
  const desa = useCallback(
    (x: T) => {
      setV(x)
      try {
        (magatzem === 'local' ? localStorage : sessionStorage).setItem(k, JSON.stringify(x))
      } catch {
        /* mode privat: no es recorda */
      }
    },
    [k, magatzem],
  )
  return [v, desa]
}

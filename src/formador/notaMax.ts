import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/** Longitud màxima de la nota del formador (`config.nota_max_caracters`); mentre no es coneix, el límit màxim de la BD. */
export function useNotaMax(): number {
  const [max, setMax] = useState(300)
  useEffect(() => {
    let viu = true
    void supabase
      .from('config')
      .select('nota_max_caracters')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        const n = (data as { nota_max_caracters?: number } | null)?.nota_max_caracters
        if (viu && typeof n === 'number' && n > 0) setMax(n)
      })
    return () => {
      viu = false
    }
  }, [])
  return max
}

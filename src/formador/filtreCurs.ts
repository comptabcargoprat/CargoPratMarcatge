import { ca } from '../i18n/ca'
import { useCursos } from './Cursos'
import { useEstat } from './estat'

export const TOTS = '__tots'
export const CAP = '__cap'
type Mode = 'actiu' | 'tots' | 'cap'

/**
 * Filtre de curs d'una pantalla. Per defecte segueix el curs actiu de la consola (l'últim triat);
 * es pot canviar a «Tots els cursos» o «Sense curs» sense perdre el curs actiu, i triar un curs concret
 * el converteix en el nou curs actiu.
 */
export function useFiltreCurs(clau: string, ambCap = false) {
  const { cursos, cursId, setCursId, carregat } = useCursos()
  const [mode, setMode] = useEstat<Mode>(`${clau}.modeCurs`, 'actiu', 'local')
  const filtre = mode === 'tots' ? TOTS : mode === 'cap' && ambCap ? CAP : cursId || TOTS
  const setFiltre = (v: string) => {
    if (v === TOTS) setMode('tots')
    else if (v === CAP) setMode('cap')
    else { setMode('actiu'); setCursId(v) }
  }
  const nom = filtre === TOTS ? ca.alumnes.totsCursos : filtre === CAP ? ca.alumnes.senseCurs : cursos.find((c) => c.id === filtre)?.nom ?? ''
  return { filtre, setFiltre, nom, carregat }
}

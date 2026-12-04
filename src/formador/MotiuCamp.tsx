import { useEffect, useId, useState } from 'react'
import { ca } from '../i18n/ca'
import { Field, Select } from '../ui'

type Props = { etiqueta: string; ajuda?: string; opcions: string[]; valor: string; onCanvi: (v: string) => void; maxLength?: number }

const ALTRE = '__altre'

/** Motiu: desplegable amb els motius habituals i l'opció «Un altre motiu…» que obre un camp de text lliure. */
export function MotiuCamp({ etiqueta, ajuda, opcions, valor, onCanvi, maxLength = 200 }: Props) {
  const idAjuda = useId()
  // Un valor que no és cap de la llista (p. ex. el proposat per un avís) es mostra directament com a text lliure
  const [lliure, setLliure] = useState(valor !== '' && !opcions.includes(valor))
  useEffect(() => {
    if (valor !== '' && !opcions.includes(valor)) setLliure(true)
  }, [valor, opcions])
  const seleccionat = lliure ? ALTRE : valor
  return (
    <div className="grid gap-2">
      <Select etiqueta={etiqueta} aria-describedby={ajuda ? idAjuda : undefined} value={seleccionat} onChange={(e) => {
        const v = e.target.value
        if (v === ALTRE) { setLliure(true); onCanvi('') } else { setLliure(false); onCanvi(v) }
      }}>
        <option value="">{ca.fitxa.motiuTria}</option>
        {opcions.map((o) => <option key={o} value={o}>{o}</option>)}
        <option value={ALTRE}>{ca.fitxa.motiuAltre}</option>
      </Select>
      {lliure ? <Field etiqueta={ca.fitxa.motiuEscriu} value={valor} onChange={(e) => onCanvi(e.target.value)} maxLength={maxLength} /> : null}
      {ajuda ? <p id={idAjuda} className="text-[13px] text-text2">{ajuda}</p> : null}
    </div>
  )
}

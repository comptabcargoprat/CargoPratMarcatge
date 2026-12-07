import type { CSSProperties, ReactNode } from 'react'
import { HEX, type Color } from '../formador/paleta'

/** Etiqueta amb la mostra del color de la paleta del calendari (el text sempre diu què és). */
export function EtiquetaColor({ color, children }: { color: Color; children: ReactNode }) {
  return (
    <span className="cp-etiq-color" style={{ '--col': HEX[color] } as CSSProperties}>
      {children}
    </span>
  )
}

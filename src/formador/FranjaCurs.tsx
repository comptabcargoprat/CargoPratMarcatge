import type { ReactNode } from 'react'
import { ca } from '../i18n/ca'
import { FranjaResum } from '../ui/Grafics'

/** Franja de context a dalt de cada pantalla: sobre quin curs es mostren les dades. */
export function FranjaCurs({ nom, camps = [] }: { nom: string; camps?: { etiqueta: string; valor: ReactNode }[] }) {
  return <FranjaResum camps={[{ etiqueta: ca.formador.guia.resumCurs, valor: nom }, ...camps]} />
}

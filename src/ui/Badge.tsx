import type { ReactNode } from 'react'
import { Icona, type NomIcona } from './Icona'

// L'estat mai es mostra només amb color: icona + text + color.
export type To = 'ok' | 'av' | 'er' | 'pe' | 'in' | 'ne'

const TONS: Record<To, { classes: string; icona: NomIcona }> = {
  ok: { classes: 'bg-ok-bg text-ok-fg border-ok-vora', icona: 'ok' }, // entrada = verd
  av: { classes: 'bg-av-bg text-av-fg border-av-vora', icona: 'rellotge' }, // sortida = ambre
  er: { classes: 'bg-er-bg text-er-fg border-er-vora', icona: 'alerta' }, // error/festiu/falta = rosa
  pe: { classes: 'bg-pe-bg text-pe-fg border-pe-vora', icona: 'espera' }, // pendent de l'alumne = porpra
  in: { classes: 'bg-in-bg text-in-fg border-in-vora', icona: 'info' }, // informació = cel
  ne: { classes: 'bg-ne-bg text-ne-fg border-ne-vora', icona: 'punt' },
}

export function Badge({ to = 'ne', children }: { to?: To; children: ReactNode }) {
  const t = TONS[to]
  return (
    <span data-ui="badge" data-to={to} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[13px] font-semibold ${t.classes}`}>
      <Icona nom={t.icona} />
      {children}
    </span>
  )
}

import type { ReactNode } from 'react'

// L'estat mai es mostra només amb color: punt de color + text.
export type To = 'ok' | 'av' | 'er' | 'pe' | 'in' | 'ne'

const TONS: Record<To, string> = {
  ok: 'bg-ok-bg text-ok-fg border-ok-vora', // entrada / assistit = verd
  av: 'bg-av-bg text-av-fg border-av-vora', // advertència = ambre
  er: 'bg-er-bg text-er-fg border-er-vora', // error / falta = vermell
  pe: 'bg-pe-bg text-pe-fg border-pe-vora', // pendent / sense sortida = taronja
  in: 'bg-in-bg text-in-fg border-in-vora', // informació = blau de marca
  ne: 'bg-ne-bg text-ne-fg border-ne-vora',
}

export function Badge({ to = 'ne', children }: { to?: To; children: ReactNode }) {
  return (
    <span data-ui="badge" data-to={to} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[13px] font-semibold ${TONS[to]}`}>
      {children}
    </span>
  )
}

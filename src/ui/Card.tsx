import type { ReactNode } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section data-ui="card" className={`rounded-2xl border border-vora bg-targeta p-4 sm:p-5 ${className}`}>{children}</section>
}

/** Xifra amb etiqueta (totals, saldo). */
export function Stat({ etiqueta, valor, nota, destacat }: { etiqueta: string; valor: ReactNode; nota?: string; destacat?: boolean }) {
  return (
    <div data-ui="stat" data-destacat={destacat || undefined}>
      <p className="text-[13px] text-text2">{etiqueta}</p>
      <p data-ui="stat-valor" className="hora text-2xl font-medium">{valor}</p>
      {nota ? <p className="text-xs text-text2">{nota}</p> : null}
    </div>
  )
}

import type { ReactNode } from 'react'
import { ca } from '../i18n/ca'
import { Button } from './Button'
import { Icona } from './Icona'

/** Estat buit: una invitació a actuar, no un decorat. */
export function Empty({ titol, text, accio }: { titol: string; text?: string; accio?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-vora p-8 text-center">
      <p className="text-lg font-bold">{titol}</p>
      {text ? <p className="mx-auto mt-1 max-w-prose text-text2">{text}</p> : null}
      {accio ? <div className="mt-4">{accio}</div> : null}
    </div>
  )
}

/** Error: explica què ha passat i com resoldre-ho. */
export function ErrorState({ titol = ca.comu.errorGeneric, detall, onReintenta }: { titol?: string; detall?: string; onReintenta?: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-er-vora bg-er-bg p-4 text-er-fg">
      <p className="flex items-center gap-2 font-bold">
        <Icona nom="alerta" className="h-5 w-5" />
        {titol}
      </p>
      {detall ? <p className="mt-1 text-[15px]">{detall}</p> : null}
      {onReintenta ? (
        <div className="mt-3">
          <Button variant="secundari" onClick={onReintenta}>{ca.comu.reintenta}</Button>
        </div>
      ) : null}
    </div>
  )
}

import type { ReactNode } from 'react'
import { ca } from '../i18n/ca'
import { useTemaNou } from '../tema'
import { Button } from './Button'
import { Icona } from './Icona'

/** Estat buit: una invitació a actuar, no un decorat. */
// TEMA-NOU · Il·lustració monocroma de traç fi (1,5 px, gris) amb un detall en blau de marca.
function Illustracio() {
  return (
    <svg className="mx-auto mb-4 h-[84px] w-[120px] text-text2" viewBox="0 0 120 84" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="30" y="8" width="70" height="50" rx="8" stroke="currentColor" opacity=".45" />
      <rect x="20" y="18" width="70" height="50" rx="8" fill="var(--c-targeta)" stroke="currentColor" />
      <path d="M32 36h30M32 46h46M32 56h20" stroke="currentColor" />
      <circle cx="90" cy="62" r="13" fill="var(--c-targeta)" stroke="#0095DA" />
      <path d="M90 56v12M84 62h12" stroke="#0095DA" />
    </svg>
  )
}

export function Empty({ titol, text, accio }: { titol: string; text?: string; accio?: ReactNode }) {
  const nou = useTemaNou() // TEMA-NOU
  return (
    <div data-ui="empty" className="rounded-2xl border border-dashed border-vora p-8 text-center">
      {nou ? <Illustracio /> : null}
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

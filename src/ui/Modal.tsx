import { useEffect, useRef, type ReactNode } from 'react'
import { ca } from '../i18n/ca'
import { Icona } from './Icona'

// <dialog> natiu: focus atrapat, Esc per tancar i aria-modal gratuïts.
export function Modal({ obert, titol, onTanca, children }: { obert: boolean; titol: string; onTanca: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (obert && !d.open) d.showModal()
    if (!obert && d.open) d.close()
  }, [obert])
  return (
    <dialog
      ref={ref}
      onClose={onTanca}
      aria-labelledby="modal-titol"
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-2xl border border-vora bg-targeta p-0 text-text backdrop:bg-black/60"
    >
      <div className="flex items-start justify-between gap-4 border-b border-vora p-4">
        <h2 id="modal-titol" className="text-lg font-bold">{titol}</h2>
        <button type="button" onClick={onTanca} aria-label={ca.comu.tanca} className="grid min-h-11 min-w-11 place-items-center rounded-xl text-text2 hover:bg-elevat">
          <Icona nom="tanca" className="h-5 w-5" />
        </button>
      </div>
      <div className="p-4">{children}</div>
    </dialog>
  )
}

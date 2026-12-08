import { useEffect, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react'
import { ca } from '../i18n/ca'
import { Icona } from './Icona'

// <dialog> natiu: focus atrapat, Esc per tancar i aria-modal gratuïts.
export function Modal({ obert, titol, onTanca, children, ample }: { obert: boolean; titol: string; onTanca: () => void; children: ReactNode; ample?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const arrossega = useRef<{ px: number; py: number; x0: number; y0: number; minX: number; maxX: number; minY: number; maxY: number } | null>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (obert && !d.open) {
      setPos({ x: 0, y: 0 })
      d.showModal()
    }
    if (!obert && d.open) d.close()
  }, [obert])

  // La finestra es mou arrossegant la capçalera; sempre en queda una part visible per poder-la recuperar.
  const inici = (e: PE<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button') || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    const baseL = r.left - pos.x
    const baseT = r.top - pos.y
    arrossega.current = {
      px: e.clientX, py: e.clientY, x0: pos.x, y0: pos.y,
      minX: -baseL - r.width + 96, maxX: window.innerWidth - baseL - 96,
      minY: -baseT, maxY: window.innerHeight - baseT - 56,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const mou = (e: PE<HTMLDivElement>) => {
    const a = arrossega.current
    if (!a) return
    setPos({
      x: Math.min(a.maxX, Math.max(a.minX, a.x0 + e.clientX - a.px)),
      y: Math.min(a.maxY, Math.max(a.minY, a.y0 + e.clientY - a.py)),
    })
  }
  const fi = () => { arrossega.current = null }
  return (
    <dialog
      ref={ref}
      onClose={onTanca}
      style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
      aria-labelledby="modal-titol"
      data-ui="modal"
      className={`m-auto ${ample ? 'w-[min(70rem,calc(100%-2rem))]' : 'w-[min(32rem,calc(100%-2rem))]'} rounded-2xl border border-vora bg-targeta p-0 text-text backdrop:bg-black/60`}
    >
      <div
        onPointerDown={inici} onPointerMove={mou} onPointerUp={fi} onPointerCancel={fi}
        title={ca.comu.mouFinestra}
        className="flex cursor-move touch-none select-none items-start justify-between gap-4 border-b border-vora p-4"
      >
        <h2 id="modal-titol" className="text-lg font-bold">{titol}</h2>
        <button type="button" onClick={onTanca} aria-label={ca.comu.tanca} className="grid min-h-11 min-w-11 place-items-center rounded-xl text-text2 hover:bg-elevat">
          <Icona nom="tanca" className="h-5 w-5" />
        </button>
      </div>
      <div className="p-4">{children}</div>
    </dialog>
  )
}

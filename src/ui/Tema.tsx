import type { ReactNode } from 'react'
import { ca } from '../i18n/ca'

/** Contenidor de mode: fosc = alumne, clar = formador. */
export function Tema({ mode, ple = true, children }: { mode: 'fosc' | 'clar'; ple?: boolean; children: ReactNode }) {
  return (
    <div className={mode === 'fosc' ? 'tema-fosc' : 'tema-clar'} style={ple ? undefined : { minHeight: 0 }}>
      {children}
    </div>
  )
}

/** Logo: usa public/logo.png si existeix; si no, mostra el nom (placeholder fins que arribi el fitxer). */
export function Logo({ sobreFosc = false }: { sobreFosc?: boolean }) {
  const base = import.meta.env.BASE_URL
  return (
    <span className={`inline-flex items-center rounded-xl px-3 py-1.5 ${sobreFosc ? 'bg-white' : ''}`}>
      <img
        src={`${base}logo.png`}
        alt={ca.comu.logoAlt}
        className="h-8 w-auto"
        onError={(e) => {
          e.currentTarget.style.display = 'none'
          e.currentTarget.nextElementSibling?.classList.remove('hidden')
        }}
      />
      <span className="hidden text-lg font-extrabold text-primari">{ca.comu.centre}</span>
    </span>
  )
}

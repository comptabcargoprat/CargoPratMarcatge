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
/** Mides del logo: normal (h-8), menú (+25 %: h-10) i login (+100 %: h-16). */
const MIDES_LOGO = { normal: 'h-8', menu: 'h-10', login: 'h-16' } as const
export function Logo({ sobreFosc = false, mida = 'normal' }: { sobreFosc?: boolean; mida?: keyof typeof MIDES_LOGO }) {
  const base = import.meta.env.BASE_URL
  return (
    <span data-ui="logo" className={`inline-flex items-center rounded-xl px-3 py-1.5 ${sobreFosc ? 'bg-white' : ''}`}>
      <img
        src={`${base}logo.png`}
        alt={ca.comu.logoAlt}
        className={`${MIDES_LOGO[mida]} w-auto`}
        onError={(e) => {
          e.currentTarget.style.display = 'none'
          e.currentTarget.nextElementSibling?.classList.remove('hidden')
        }}
      />
      <span className={`hidden font-extrabold text-primari ${mida === 'login' ? 'text-3xl' : mida === 'menu' ? 'text-xl' : 'text-lg'}`}>{ca.comu.centre}</span>
    </span>
  )
}

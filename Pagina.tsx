import type { ReactNode } from 'react'
import { Logo, Tema } from '../ui'

/** Marc comú de les pantalles de l'alumne (mode fosc, una columna). */
export default function Pagina({ curs, children }: { curs?: string; children: ReactNode }) {
  return (
    <Tema mode="fosc">
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 p-4 pb-10">
        <header className="flex items-center justify-between gap-3">
          <Logo sobreFosc mida="menu" />
          {curs ? <span className="text-[13px] text-text2">{curs}</span> : null}
        </header>
        {children}
      </main>
    </Tema>
  )
}

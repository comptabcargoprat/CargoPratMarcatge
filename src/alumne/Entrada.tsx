import { ca } from '../i18n/ca'
import { Logo, Tema } from '../ui'

// Marcador de posició de S0-S7 (mòbil #/q/:token i PC #/pc/:token). Es construeix al fil 4.
export default function Entrada() {
  return (
    <Tema mode="fosc">
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
        <Logo sobreFosc />
        <p className="text-text2">{ca.alumne.enConstruccio}</p>
      </main>
    </Tema>
  )
}

import { ca } from '../i18n/ca'
import { Logo, Tema } from '../ui'

export default function Inici() {
  return (
    <Tema mode="fosc">
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
        <Logo sobreFosc mida="login" />
        <h1 className="text-2xl font-bold">{ca.alumne.iniciTitol}</h1>
        <p className="text-text2">{ca.alumne.iniciText}</p>
      </main>
    </Tema>
  )
}

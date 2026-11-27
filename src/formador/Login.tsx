import { ca } from '../i18n/ca'
import { Logo, Tema } from '../ui'

// Marcador de posició de la consola de formador (F0-F12). Es construeix al fil 5.
export default function Login() {
  return (
    <Tema mode="clar">
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
        <Logo />
        <h1 className="text-2xl font-bold">{ca.formador.loginTitol}</h1>
        <p className="text-text2">{ca.formador.enConstruccio}</p>
      </main>
    </Tema>
  )
}

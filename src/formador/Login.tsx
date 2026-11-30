import { useState } from 'react'
import { ca } from '../i18n/ca'
import { supabase } from '../lib/supabase'
import { Button, Card, Field, Logo, Tema } from '../ui'
import { useAuth } from './Auth'

// F0 · Login: correu → codi de 6 xifres. Cap botó Google/Microsoft (futur).
export default function Login() {
  const { avis, entra } = useAuth()
  const [correu, setCorreu] = useState('')
  const [codi, setCodi] = useState('')
  const [enviat, setEnviat] = useState(false)
  const [carregant, setCarregant] = useState(false)
  const [error, setError] = useState('')
  const t = ca.formador

  const envia = async () => {
    const c = correu.trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c)) return setError(t.correuFalta)
    setError('')
    setCarregant(true)
    // shouldCreateUser: un formador nou s'ha de poder crear; el disparador de la BD rebutja els correus fora de llista (DEC-23)
    const { error: e } = await supabase.auth.signInWithOtp({ email: c, options: { shouldCreateUser: true } })
    setCarregant(false)
    if (e) {
      if (e.status === 429 || /rate|security purposes/i.test(e.message)) return setError(t.esperaReenvia)
      return setError(t.noAutoritzat + ' ' + t.noAutoritzatText)
    }
    setCorreu(c)
    setEnviat(true)
  }

  const verifica = async () => {
    if (!/^\d{6}$/.test(codi.trim())) return setError(t.codiFalta)
    setError('')
    setCarregant(true)
    const { error: e } = await supabase.auth.verifyOtp({ email: correu, token: codi.trim(), type: 'email' })
    if (e) {
      setCarregant(false)
      return setError(t.codiIncorrecte)
    }
    await entra() // si el correu no té accés, AuthProvider tanca la sessió i mostra l'avís
    setCarregant(false)
  }

  return (
    <Tema mode="clar">
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-4">
        <div className="text-center">
          <Logo />
          <h1 className="mt-4 text-2xl font-bold">{t.loginTitol}</h1>
        </div>
        <Card>
          {avis ? (
            <p role="alert" className="mb-4 rounded-xl border border-av-vora bg-av-bg p-3 text-[15px] font-semibold text-av-fg">{avis}</p>
          ) : null}
          {!enviat ? (
            <div className="grid gap-4">
              <p className="text-text2">{t.loginText}</p>
              <Field
                etiqueta={t.correu}
                type="email"
                inputMode="email"
                autoComplete="email"
                value={correu}
                onChange={(e) => setCorreu(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void envia()}
                error={error}
              />
              <Button onClick={() => void envia()} carregant={carregant}>{carregant ? t.enviant : t.enviaCodi}</Button>
            </div>
          ) : (
            <div className="grid gap-4">
              <p className="text-text2">{t.codiEnviat(correu)}</p>
              <Field
                etiqueta={t.codi}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={codi}
                onChange={(e) => setCodi(e.target.value.replace(/\D/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && void verifica()}
                error={error}
              />
              <Button onClick={() => void verifica()} carregant={carregant}>{t.entra}</Button>
              <div className="flex flex-wrap justify-between gap-2">
                <Button variant="fantasma" onClick={() => void envia()} disabled={carregant}>{t.reenvia}</Button>
                <Button
                  variant="fantasma"
                  onClick={() => {
                    setEnviat(false)
                    setCodi('')
                    setError('')
                  }}
                >
                  {t.canviaCorreu}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </main>
    </Tema>
  )
}

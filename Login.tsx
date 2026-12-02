import { useState } from 'react'
import { ca } from '../i18n/ca'
import { supabase } from '../lib/supabase'
import { Button, Card, Field, Logo, Tema } from '../ui'
import { useAuth } from './Auth'
import { FormContrasenya } from './FormContrasenya'

type Pas = 'pass' | 'correu' | 'codi'

// F0 · Login amb correu + contrasenya. El codi de 6 xifres al correu només serveix per recuperar l'accés o crear la contrasenya (primer accés).
export default function Login() {
  const { fase, avis, entra, desaContrasenya, formador } = useAuth()
  const [pas, setPas] = useState<Pas>('pass')
  const [correu, setCorreu] = useState('')
  const [contrasenya, setContrasenya] = useState('')
  const [codi, setCodi] = useState('')
  const [carregant, setCarregant] = useState(false)
  const [error, setError] = useState('')
  const t = ca.formador

  const validaCorreu = () => {
    const c = correu.trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c)) {
      setError(t.correuFalta)
      return null
    }
    setCorreu(c)
    return c
  }

  const entraPass = async () => {
    const c = validaCorreu()
    if (!c) return
    if (!contrasenya) return setError(t.contrasenyaFalta)
    setError('')
    setCarregant(true)
    const { error: e } = await supabase.auth.signInWithPassword({ email: c, password: contrasenya })
    if (e) {
      setCarregant(false)
      return setError(e.status === 429 ? t.esperaReenvia : t.credencialsErronies)
    }
    await entra()
    setCarregant(false)
  }

  const enviaCodi = async () => {
    const c = validaCorreu()
    if (!c) return
    setError('')
    setCarregant(true)
    // shouldCreateUser: un formador nou s'ha de poder crear; el disparador de la BD rebutja els correus fora de llista (DEC-23)
    const { error: e } = await supabase.auth.signInWithOtp({ email: c, options: { shouldCreateUser: true } })
    setCarregant(false)
    if (e) {
      if (e.status === 429 || /rate|security purposes/i.test(e.message)) return setError(t.esperaReenvia)
      return setError(t.noAutoritzat + ' ' + t.noAutoritzatText)
    }
    setPas('codi')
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
    await entra({ forcaContrasenya: true }) // després del codi cal triar una contrasenya nova
    setCarregant(false)
  }

  // Sessió vàlida però falta triar la contrasenya (primer accés o recuperació)
  if (fase === 'contrasenya') {
    return (
      <Tema mode="clar">
        <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-4">
          <div className="text-center">
            <Logo mida="login" />
            <h1 className="mt-4 text-2xl font-bold">{t.novaTitol}</h1>
            {formador ? <p className="mt-1 text-text2">{formador.email}</p> : null}
          </div>
          <Card className="grid gap-4">
            <p className="text-text2">{t.novaText}</p>
            <FormContrasenya onDesa={desaContrasenya} />
          </Card>
        </main>
      </Tema>
    )
  }

  return (
    <Tema mode="clar">
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-4">
        <div className="text-center">
          <Logo mida="login" />
          <h1 className="mt-4 text-2xl font-bold">{pas === 'pass' ? t.loginTitol : t.recuperaTitol}</h1>
        </div>
        <Card>
          {avis ? (
            <p role="alert" className="mb-4 rounded-xl border border-av-vora bg-av-bg p-3 text-[15px] font-semibold text-av-fg">{avis}</p>
          ) : null}

          {pas === 'pass' ? (
            <div className="grid gap-4">
              <p className="text-text2">{t.loginText}</p>
              <Field etiqueta={t.correu} type="email" inputMode="email" autoComplete="username" value={correu} onChange={(e) => setCorreu(e.target.value)} />
              <Field
                etiqueta={t.contrasenya}
                type="password"
                autoComplete="current-password"
                value={contrasenya}
                onChange={(e) => setContrasenya(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void entraPass()}
                error={error}
              />
              <Button onClick={() => void entraPass()} carregant={carregant}>{t.entraPass}</Button>
              <Button
                variant="fantasma"
                onClick={() => {
                  setPas('correu')
                  setError('')
                }}
              >
                {t.oblidada}
              </Button>
            </div>
          ) : null}

          {pas === 'correu' ? (
            <div className="grid gap-4">
              <p className="text-text2">{t.recuperaText}</p>
              <Field
                etiqueta={t.correu}
                type="email"
                inputMode="email"
                autoComplete="username"
                value={correu}
                onChange={(e) => setCorreu(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void enviaCodi()}
                error={error}
              />
              <Button onClick={() => void enviaCodi()} carregant={carregant}>{carregant ? t.enviant : t.enviaCodi}</Button>
              <Button variant="fantasma" onClick={() => { setPas('pass'); setError('') }}>{t.tornaContrasenya}</Button>
            </div>
          ) : null}

          {pas === 'codi' ? (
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
                <Button variant="fantasma" onClick={() => void enviaCodi()} disabled={carregant}>{t.reenvia}</Button>
                <Button variant="fantasma" onClick={() => { setPas('pass'); setCodi(''); setError('') }}>{t.tornaContrasenya}</Button>
              </div>
            </div>
          ) : null}
        </Card>
      </main>
    </Tema>
  )
}

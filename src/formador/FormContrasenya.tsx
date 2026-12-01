import { useState } from 'react'
import { ca } from '../i18n/ca'
import { Button, Field } from '../ui'

/** Mínim de la pantalla (DEC-82). Ha de coincidir amb «Minimum password length» de Supabase Auth. */
const MIN_CONTRASENYA = 8

// Camps de contrasenya nova + repetició. `onDesa` retorna un missatge d'error o null si ha anat bé.
export function FormContrasenya({ onDesa }: { onDesa: (contrasenya: string) => Promise<string | null> }) {
  const t = ca.formador
  const [p1, setP1] = useState('')
  const [p2, setP2] = useState('')
  const [error, setError] = useState('')
  const [desant, setDesant] = useState(false)

  const desa = async () => {
    if (p1.length < MIN_CONTRASENYA) return setError(t.novaCurta)
    if (p1 !== p2) return setError(t.novaDiferent)
    setError('')
    setDesant(true)
    const e = await onDesa(p1)
    setDesant(false)
    if (e) setError(e)
    else {
      setP1('')
      setP2('')
    }
  }

  return (
    <div className="grid gap-4">
      <Field etiqueta={t.novaPass} type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} />
      <Field
        etiqueta={t.novaRepeteix}
        type="password"
        autoComplete="new-password"
        value={p2}
        onChange={(e) => setP2(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && void desa()}
        error={error}
      />
      <Button onClick={() => void desa()} carregant={desant}>{t.novaDesa}</Button>
    </div>
  )
}

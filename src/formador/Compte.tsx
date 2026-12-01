import { useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { Button, Card, Field, Stat, useToast } from '../ui'
import { useAuth } from './Auth'
import { FormContrasenya } from './FormContrasenya'

// F12 · El meu compte: nom (a la BD), contrasenya (a Supabase Auth); el correu el canvia un admin.
export default function Compte() {
  const { formador, surt, actualitza, desaContrasenya } = useAuth()
  const avisa = useToast()
  const t = ca.formador
  const [nom, setNom] = useState(formador?.nom ?? '')
  const [desant, setDesant] = useState(false)
  if (!formador) return null

  const desaNom = async () => {
    setDesant(true)
    try {
      await rpcFormador('f_compte_desar', { p_nom: nom })
      await actualitza()
      avisa('ok', t.compteDesat)
    } catch (e) {
      avisa('er', (e as Error).message)
    }
    setDesant(false)
  }

  const canviaContrasenya = async (p: string) => {
    const e = await desaContrasenya(p)
    if (!e) avisa('ok', t.contrasenyaDesada)
    return e
  }

  return (
    <div className="grid max-w-xl gap-4">
      <h1 className="text-2xl font-bold">{t.compteTitol}</h1>
      <Card className="grid gap-4">
        <Field etiqueta={t.compteNom} value={nom} maxLength={80} onChange={(e) => setNom(e.target.value)} />
        <div><Button carregant={desant} onClick={() => void desaNom()} disabled={nom.trim() === formador.nom}>{t.compteDesa}</Button></div>
        <Stat etiqueta={t.compteCorreu} valor={<span className="break-all font-sans text-xl">{formador.email}</span>} />
        <p className="-mt-2 text-[13px] text-text2">{t.compteCorreuAjuda}</p>
        <Stat etiqueta={t.compteRol} valor={<span className="font-sans text-xl">{formador.rol === 'admin' ? t.rolAdmin : t.rolFormador}</span>} />
      </Card>
      <Card className="grid gap-4">
        <h2 className="text-lg font-bold">{t.compteContrasenyaTitol}</h2>
        <FormContrasenya onDesa={canviaContrasenya} />
      </Card>
      <p className="text-[13px] text-text2">{t.sessioInfo}</p>
      <div><Button variant="secundari" onClick={() => void surt()}>{t.tancaSessio}</Button></div>
    </div>
  )
}

import { ca } from '../i18n/ca'
import { Button, Card, Stat } from '../ui'
import { useAuth } from './Auth'

// F12 · El meu compte
export default function Compte() {
  const { formador, surt } = useAuth()
  const t = ca.formador
  if (!formador) return null
  return (
    <div className="grid max-w-xl gap-4">
      <h1 className="text-2xl font-bold">{t.compteTitol}</h1>
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <Stat etiqueta={t.compteNom} valor={<span className="font-sans text-xl">{formador.nom}</span>} />
          <Stat etiqueta={t.compteRol} valor={<span className="font-sans text-xl">{formador.rol === 'admin' ? t.rolAdmin : t.rolFormador}</span>} />
          <div className="sm:col-span-2">
            <Stat etiqueta={t.compteCorreu} valor={<span className="font-sans text-xl break-all">{formador.email}</span>} />
          </div>
        </div>
        <p className="mt-4 text-[13px] text-text2">{t.sessioInfo}</p>
      </Card>
      <div><Button variant="secundari" onClick={() => void surt()}>{t.tancaSessio}</Button></div>
    </div>
  )
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { rpcAlumne, type AuthAlumne } from '../lib/api'
import { emmagatzematgePersistent, tokenDispositiu } from '../lib/deviceToken'
import { Button, Card, ErrorState, Field, Icona, Spinner } from '../ui'
import Pagina from './Pagina'
import Sessio from './Sessio'
import type { Estat } from './tipus'

type Fase =
  | { t: 'carrega' }
  | { t: 'vincular' }
  | { t: 'caducat'; missatge: string }
  | { t: 'baixa'; missatge: string }
  | { t: 'error'; missatge: string }
  | { t: 'sessio'; estat: Estat }

const NAVEGADOR_INTEGRAT = /FBAN|FBAV|Instagram|MicroMessenger|WhatsApp|Snapchat|Line\/|GSA\/|; wv\)/i

/** Entrada de mòbil (#/q/:tokenPorta): S0 resolució, S1 vincular, S6 QR caducat, i la sessió. */
export default function Mobil() {
  const { tokenPorta = '' } = useParams()
  const auth: AuthAlumne = useMemo(() => ({ canal: 'mobil', token: tokenPorta, dispositiu: tokenDispositiu() }), [tokenPorta])
  const [fase, setFase] = useState<Fase>({ t: 'carrega' })

  const resol = useCallback(async () => {
    setFase({ t: 'carrega' })
    const r = await rpcAlumne<Estat>('alumne_estat', { p_auth: auth })
    if (r.ok) return setFase({ t: 'sessio', estat: r as unknown as Estat })
    if (r.codi === 'NO_VINCULAT') return setFase({ t: 'vincular' })
    if (r.codi === 'QR_CADUCAT') return setFase({ t: 'caducat', missatge: r.missatge })
    if (r.codi === 'BAIXA_SENSE_ACCES') return setFase({ t: 'baixa', missatge: r.missatge })
    setFase({ t: 'error', missatge: r.missatge })
  }, [auth])

  useEffect(() => { void resol() }, [resol])

  const perdut = useCallback((codi: string, missatge: string) => {
    if (codi === 'QR_CADUCAT') setFase({ t: 'caducat', missatge })
    else void resol()
  }, [resol])

  if (fase.t === 'sessio') return <Sessio auth={auth} estatInicial={fase.estat} onPerdut={perdut} />

  return (
    <Pagina>
      {fase.t === 'carrega' && <Spinner etiqueta={ca.alumne.comprovant} className="justify-center py-10" />}
      {fase.t === 'error' && <ErrorState titol={ca.alumne.senseConnexio} detall={fase.missatge} onReintenta={resol} />}
      {fase.t === 'caducat' && (
        <Card className="text-center">
          <div role="alert" className="flex flex-col items-center gap-3 py-4">
            <Icona nom="alerta" className="h-10 w-10 text-er-fg" />
            <h1 className="text-xl font-bold">{ca.alumne.caducatTitol}</h1>
            <p className="text-text2">{ca.alumne.caducatText}</p>
          </div>
        </Card>
      )}
      {fase.t === 'baixa' && (
        <Card className="text-center">
          <div role="alert" className="flex flex-col items-center gap-3 py-4">
            <Icona nom="alerta" className="h-10 w-10 text-er-fg" />
            <h1 className="text-xl font-bold">{ca.alumne.baixaTitol}</h1>
            <p className="text-text2">{fase.missatge}</p>
          </div>
        </Card>
      )}
      {fase.t === 'vincular' && <Vincular porta={tokenPorta} onFet={resol} />}
    </Pagina>
  )
}

/** S1 Vincular el dispositiu. */
function Vincular({ porta, onFet }: { porta: string; onFet: () => void }) {
  const [nom, setNom] = useState('')
  const [pin, setPin] = useState('')
  const [err, setErr] = useState('')
  const [carregant, setCarregant] = useState(false)
  const integrat = NAVEGADOR_INTEGRAT.test(navigator.userAgent)
  const sensePersist = !emmagatzematgePersistent()

  const vincula = async () => {
    setErr('')
    if (nom.trim().length < 2 || !/^\d{4}$/.test(pin)) return setErr(ca.alumne.pinFalta)
    setCarregant(true)
    const r = await rpcAlumne('alumne_vincular', {
      p_porta: porta, p_alias: nom, p_pin: pin, p_dispositiu: tokenDispositiu(), p_info: navigator.userAgent.slice(0, 120),
    })
    setCarregant(false)
    if (r.ok) return onFet()
    setErr(r.missatge)
    setPin('')
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">{ca.alumne.vincularTitol}</h1>
        <p className="text-text2">{ca.alumne.vincularText}</p>
      </div>
      {(integrat || sensePersist) && (
        <p role="note" className="flex items-start gap-2 rounded-xl border border-av-vora bg-av-bg p-3 text-[15px] text-av-fg">
          <Icona nom="alerta" className="mt-1 h-4 w-4 shrink-0" />
          {integrat ? ca.alumne.navegadorIntegrat : ca.alumne.sensePersistencia}
        </p>
      )}
      <Field etiqueta={ca.alumne.nom} ajuda={ca.alumne.nomAjuda} value={nom} onChange={(e) => setNom(e.target.value)}
        autoComplete="off" autoCorrect="off" spellCheck={false} name="cpm-nom" />
      <Field etiqueta={ca.alumne.pin} ajuda={ca.alumne.pinAjuda} value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
        type="password" inputMode="numeric" autoComplete="off" maxLength={4} name="cpm-pin"
        onKeyDown={(e) => { if (e.key === 'Enter') void vincula() }} />
      {err && (
        <p role="alert" className="flex items-start gap-2 text-[15px] font-semibold text-er-fg">
          <Icona nom="alerta" className="mt-1 h-4 w-4 shrink-0" />{err}
        </p>
      )}
      <Button carregant={carregant} onClick={vincula}>{ca.alumne.vincula}</Button>
    </Card>
  )
}

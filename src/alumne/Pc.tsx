import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { rpcAlumne, type AuthAlumne } from '../lib/api'
import { Button, Card, Field, Icona } from '../ui'
import Pagina from './Pagina'
import Sessio from './Sessio'
import type { Estat } from './tipus'

const SEGONS = 60
const CLAU_EQUIP = 'cpm.equip'
const equipDesat = () => { try { return localStorage.getItem(CLAU_EQUIP) ?? '' } catch { return '' } }

/** S7 Sessió PC (#/pc/:tokenPc): nom + PIN a cada acció, només en memòria, tancament als 60 s. */
export default function Pc() {
  const { tokenPc = '' } = useParams()
  const [sessio, setSessio] = useState<{ auth: AuthAlumne; estat: Estat } | null>(null)
  const [nom, setNom] = useState('')
  const [pin, setPin] = useState('')
  const [equip, setEquip] = useState(equipDesat)
  const [err, setErr] = useState('')
  const [caducat, setCaducat] = useState(false)
  const [avis, setAvis] = useState('')
  const [carregant, setCarregant] = useState(false)
  const [resta, setResta] = useState(SEGONS)
  const ultima = useRef(Date.now())

  const tanca = useCallback((missatge = '') => {
    setSessio(null); setNom(''); setPin(''); setAvis(missatge)
  }, [])

  // Compte enrere d'inactivitat (visible): qualsevol interacció el reinicia.
  useEffect(() => {
    if (!sessio) return
    ultima.current = Date.now()
    setResta(SEGONS)
    const id = setInterval(() => {
      const r = SEGONS - Math.floor((Date.now() - ultima.current) / 1000)
      setResta(Math.max(0, r))
      if (r <= 0) tanca(ca.alumne.pcTancada)
    }, 500)
    return () => clearInterval(id)
  }, [sessio, tanca])

  const activitat = () => { ultima.current = Date.now() }
  const tancaManual = useCallback(() => tanca(), [tanca])
  const perdut = useCallback((_c: string, m: string) => tanca(m), [tanca])

  const entra = async () => {
    setErr(''); setAvis('')
    if (nom.trim().length < 2 || !/^\d{4}$/.test(pin)) return setErr(ca.alumne.pinFalta)
    setCarregant(true)
    const nomEquip = equip.trim().slice(0, 40)
    try { localStorage.setItem(CLAU_EQUIP, nomEquip) } catch { /* mode privat: no es recorda */ }
    const auth: AuthAlumne = { canal: 'pc', token: tokenPc, alias: nom, pin, ...(nomEquip ? { equip: nomEquip } : {}) }
    const r = await rpcAlumne<Estat>('alumne_estat', { p_auth: auth })
    setCarregant(false)
    if (r.ok) return setSessio({ auth, estat: r as unknown as Estat })
    if (r.codi === 'QR_CADUCAT') setCaducat(true)
    setErr(r.missatge)
    setPin('')
  }

  if (sessio) {
    return (
      <div className="pb-16" onPointerDown={activitat} onKeyDown={activitat} onInput={activitat} onScroll={activitat}>
        <Sessio auth={sessio.auth} estatInicial={sessio.estat} onTanca={tancaManual} onPerdut={perdut} />
        <div
          role="timer"
          style={{ minHeight: 0 }}
          className={`tema-fosc fixed inset-x-0 bottom-0 z-10 flex items-center justify-center gap-2 border-t-2 px-4 py-3 text-lg font-bold ${resta <= 10 ? 'border-av-vora bg-av-bg text-av-fg' : 'border-vora bg-elevat text-text'}`}
        >
          <Icona nom="rellotge" className="h-6 w-6" />
          <span>{ca.alumne.pcTemps(resta)}</span>
        </div>
      </div>
    )
  }

  return (
    <Pagina>
      {caducat ? (
        <Card className="text-center">
          <div role="alert" className="flex flex-col items-center gap-3 py-4">
            <Icona nom="alerta" className="h-10 w-10 text-er-fg" />
            <p className="text-text2">{ca.alumne.caducatPc}</p>
          </div>
        </Card>
      ) : (
        <Card className="flex flex-col gap-4">
          <div>
            <h1 className="text-2xl font-bold">{ca.alumne.pcTitol}</h1>
            <p className="text-text2">{ca.alumne.pcText}</p>
          </div>
          {avis && <p role="status" className="flex items-start gap-2 text-[15px] text-in-fg"><Icona nom="info" className="mt-1 h-4 w-4 shrink-0" />{avis}</p>}
          <Field etiqueta={ca.alumne.nom} value={nom} onChange={(e) => setNom(e.target.value)}
            autoComplete="off" autoCorrect="off" spellCheck={false} name="cpm-pc-nom" />
          <Field etiqueta={ca.alumne.pin} ajuda={ca.alumne.pinAjuda} value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            type="password" inputMode="numeric" autoComplete="off" maxLength={4} name="cpm-pc-pin"
            onKeyDown={(e) => { if (e.key === 'Enter') void entra() }} />
          <Field etiqueta={ca.alumne.equip} ajuda={ca.alumne.equipAjuda} value={equip} onChange={(e) => setEquip(e.target.value.slice(0, 40))}
            autoComplete="off" spellCheck={false} name="cpm-pc-equip" />
          {err && <p role="alert" className="flex items-start gap-2 text-[15px] font-semibold text-er-fg"><Icona nom="alerta" className="mt-1 h-4 w-4 shrink-0" />{err}</p>}
          <Button carregant={carregant} onClick={entra}>{ca.alumne.entra}</Button>
        </Card>
      )}
    </Pagina>
  )
}

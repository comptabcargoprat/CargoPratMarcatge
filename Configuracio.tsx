import { useCallback, useEffect, useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { supabase } from '../lib/supabase'
import { Badge, Button, Card, ErrorState, Field, Modal, Qr, Select, Spinner, useToast } from '../ui'
import { useAuth } from './Auth'

type Cfg = {
  nom_centre: string; any_academic: string; token_porta: string; token_pc: string
  codi_dia_actiu: boolean; mode_xarxa: 'marcar' | 'bloquejar'; xarxes_centre: string[]
  antirebot_segons: number; dispositius_max: number; formador_pot_desvincular: boolean
  pin_intents_max: number; pin_bloqueig_minuts: number
  avis_max_caracters: number; nota_max_caracters: number; avis_dies_enrere: number; avis_dies_endavant: number; avis_max_dia: number
  hores_dia_per_defecte: number; retencio_mesos: number; purga_activa: boolean
}
const COLUMNES =
  'nom_centre,any_academic,token_porta,token_pc,codi_dia_actiu,mode_xarxa,xarxes_centre,antirebot_segons,dispositius_max,formador_pot_desvincular,pin_intents_max,pin_bloqueig_minuts,avis_max_caracters,nota_max_caracters,avis_dies_enrere,avis_dies_endavant,avis_max_dia,hores_dia_per_defecte,retencio_mesos,purga_activa'

const NUMS = [
  'antirebot_segons', 'dispositius_max', 'pin_intents_max', 'pin_bloqueig_minuts', 'avis_max_caracters',
  'nota_max_caracters', 'avis_dies_enrere', 'avis_dies_endavant', 'avis_max_dia', 'hores_dia_per_defecte', 'retencio_mesos',
] as const

const base = () => `${window.location.origin}${import.meta.env.BASE_URL}`
const enllacPorta = (t: string) => `${base()}#/q/${t}`
const enllacPc = (t: string) => `${base()}#/pc/${t}`

function Interruptor({ etiqueta, ajuda, valor, onCanvi, desactivat }: { etiqueta: string; ajuda?: string; valor: boolean; onCanvi: (v: boolean) => void; desactivat: boolean }) {
  return (
    <label className="flex min-h-11 items-start gap-3">
      <input type="checkbox" className="mt-1 h-5 w-5 accent-primari" checked={valor} disabled={desactivat} onChange={(e) => onCanvi(e.target.checked)} />
      <span>
        <span className="block text-[15px] font-semibold">{etiqueta}</span>
        {ajuda ? <span className="block text-[13px] text-text2">{ajuda}</span> : null}
      </span>
    </label>
  )
}

// Imprimeix només la zona .zona-impressio (QR gran amb títol), sense la resta de la pàgina
function imprimeix() {
  document.body.classList.add('imprimint-zona')
  const neteja = () => {
    document.body.classList.remove('imprimint-zona')
    window.removeEventListener('afterprint', neteja)
  }
  window.addEventListener('afterprint', neteja)
  window.print()
}

function Enllac({ titol, text, url, qr, desactivat, onRegenera }: { titol: string; text: string; url: string; qr?: boolean; desactivat: boolean; onRegenera: () => void }) {
  const avisa = useToast()
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(url)
      avisa('ok', ca.comu.copiat)
    } catch {
      avisa('er', ca.comu.errorGeneric)
    }
  }
  return (
    <Card className="grid gap-3">
      <h3 className="text-lg font-bold">{titol}</h3>
      <p className="text-text2">{text}</p>
      {qr ? <Qr text={url} etiqueta={titol} /> : null}
      <p className="break-all rounded-xl border border-vora bg-elevat p-2 font-mono text-[13px]">{url}</p>
      <div className="no-imprimir flex flex-wrap gap-2">
        <Button variant="secundari" onClick={() => void copia()}>{ca.comu.copia}</Button>
        {qr ? <Button variant="secundari" onClick={imprimeix}>{ca.formador.cfgImprimeixQr}</Button> : null}
        {!desactivat ? <Button variant="perill" onClick={onRegenera}>{ca.formador.cfgRegenera}</Button> : null}
      </div>
    </Card>
  )
}

// F10 · Configuració (admin edita; formador només llegeix)
export default function Configuracio() {
  const { esAdmin } = useAuth()
  const avisa = useToast()
  const t = ca.formador
  const [cfg, setCfg] = useState<Cfg | null>(null)
  const [v, setV] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [desant, setDesant] = useState(false)
  const [regenera, setRegenera] = useState<'porta' | 'pc' | null>(null)
  const [dins, setDins] = useState<'si' | 'no' | 'desconegut' | 'senseIp' | null>(null)
  const [comprovant, setComprovant] = useState(false)

  const carrega = useCallback(async () => {
    const { data, error: e } = await supabase.from('config').select(COLUMNES).eq('id', 1).single()
    if (e) return setError(e.message)
    const c = data as unknown as Cfg
    setError('')
    setCfg(c)
    const f: Record<string, string> = { nom_centre: c.nom_centre, any_academic: c.any_academic }
    NUMS.forEach((k) => (f[k] = String(c[k])))
    setV(f)
  }, [])
  useEffect(() => {
    void carrega()
  }, [carrega])

  if (error) return <ErrorState titol={t.cfgErrorCarrega} detall={error} onReintenta={() => void carrega()} />
  if (!cfg) return <Spinner etiqueta={ca.comu.carregant} />

  const ro = !esAdmin
  const camp = (k: string, etiqueta: string, ajuda?: string) => (
    <Field etiqueta={etiqueta} ajuda={ajuda} inputMode="decimal" value={v[k] ?? ''} disabled={ro} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
  )

  // Desa un o més valors de cop; mostra l'error del servidor tal qual (ja en català)
  const desa = async (valors: Record<string, unknown>, ok = t.cfgDesat) => {
    setDesant(true)
    try {
      await rpcFormador('f_config_desar', { p_valors: valors })
      avisa('ok', ok)
      await carrega()
    } catch (e) {
      avisa('er', (e as Error).message)
    }
    setDesant(false)
  }

  const desaForm = () => {
    const valors: Record<string, unknown> = { nom_centre: v.nom_centre, any_academic: v.any_academic }
    for (const k of NUMS) {
      const n = Number(String(v[k]).replace(',', '.'))
      if (!Number.isFinite(n)) return avisa('er', ca.comu.errorGeneric)
      valors[k] = n
    }
    void desa(valors)
  }

  const confirmaRegenera = async () => {
    const tipus = regenera
    setRegenera(null)
    if (!tipus) return
    try {
      await rpcFormador<string>('f_token_regenerar', { p_tipus: tipus })
      avisa('ok', t.cfgRegenerat)
      await carrega()
    } catch (e) {
      avisa('er', (e as Error).message)
    }
  }

  const comprovaXarxa = async () => {
    setComprovant(true)
    try {
      const r = await rpcFormador<{ ip: string | null; dins_xarxa_centre: boolean | null }>('f_xarxa_estat')
      // null = sense xarxes configurades o IP no detectada (el servidor no pot decidir)
      if (r.dins_xarxa_centre === true) setDins('si')
      else if (r.dins_xarxa_centre === false) setDins('no')
      else setDins(r.ip ? 'desconegut' : 'senseIp')
    } catch (e) {
      avisa('er', (e as Error).message)
    }
    setComprovant(false)
  }
  const afegeixXarxa = async () => {
    try {
      await rpcFormador<string>('f_xarxa_afegir_actual')
      avisa('ok', t.cfgXarxaAfegida)
      await carrega()
      await comprovaXarxa()
    } catch (e) {
      avisa('er', (e as Error).message)
    }
  }

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">{t.cfgTitol}</h1>
      {ro ? <p className="rounded-xl border border-in-vora bg-in-bg p-3 font-semibold text-in-fg">{t.cfgNomesLectura}</p> : null}

      <section className="grid gap-3">
        <h2 className="text-xl font-bold">{t.cfgAccesTitol}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Enllac titol={t.cfgQrTitol} text={t.cfgQrText} url={enllacPorta(cfg.token_porta)} qr desactivat={ro} onRegenera={() => setRegenera('porta')} />
          <Enllac titol={t.cfgPcTitol} text={t.cfgPcText} url={enllacPc(cfg.token_pc)} desactivat={ro} onRegenera={() => setRegenera('pc')} />
        </div>
      </section>

      <section className="grid gap-3">
        <h2 className="text-xl font-bold">{t.cfgXarxaTitol}</h2>
        <Card className="grid gap-4">
          <p className="text-text2">{t.cfgXarxaText}</p>
          <Select
            etiqueta={t.cfgModeXarxa}
            value={cfg.mode_xarxa}
            disabled={ro || desant}
            onChange={(e) => void desa({ mode_xarxa: e.target.value })}
            className="max-w-sm"
          >
            <option value="marcar">{t.cfgModeMarcar}</option>
            <option value="bloquejar">{t.cfgModeBloquejar}</option>
          </Select>
          <div>
            <p className="mb-1 text-[15px] font-semibold">{t.cfgXarxes}</p>
            {cfg.xarxes_centre.length === 0 ? (
              <p className="text-text2">{t.cfgXarxesBuit}</p>
            ) : (
              <ul className="grid gap-2">
                {cfg.xarxes_centre.map((x) => (
                  <li key={x} className="flex items-center justify-between gap-3 rounded-xl border border-vora bg-elevat px-3 py-1.5">
                    <span className="font-mono text-[14px]">{x}</span>
                    {!ro ? (
                      <Button variant="fantasma" disabled={desant} onClick={() => void desa({ xarxes_centre: cfg.xarxes_centre.filter((y) => y !== x) })}>
                        {t.cfgXarxaTreu}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secundari" carregant={comprovant} onClick={() => void comprovaXarxa()}>{t.cfgXarxaComprova}</Button>
            {!ro ? <Button variant="secundari" onClick={() => void afegeixXarxa()}>{t.cfgXarxaAfegeix}</Button> : null}
            {dins === null ? null : (
              <span role="status">
                <Badge to={dins === 'si' ? 'ok' : dins === 'no' ? 'av' : 'in'}>
                  {dins === 'si' ? t.cfgXarxaDins : dins === 'no' ? t.cfgXarxaFora : dins === 'desconegut' ? t.cfgXarxaDesconeguda : t.cfgXarxaSenseIp}
                </Badge>
              </span>
            )}
          </div>
          <Interruptor
            etiqueta={t.cfgCodiDia}
            ajuda={t.cfgCodiDiaAjuda}
            valor={cfg.codi_dia_actiu}
            desactivat={ro || desant}
            onCanvi={(x) => void desa({ codi_dia_actiu: x })}
          />
        </Card>
      </section>

      <section className="grid gap-3">
        <h2 className="text-xl font-bold">{t.cfgCentre}</h2>
        <Card className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field etiqueta={t.cfgNomCentre} value={v.nom_centre ?? ''} disabled={ro} onChange={(e) => setV({ ...v, nom_centre: e.target.value })} />
            <Field etiqueta={t.cfgAny} value={v.any_academic ?? ''} disabled={ro} onChange={(e) => setV({ ...v, any_academic: e.target.value })} />
            {camp('hores_dia_per_defecte', t.cfgHores)}
          </div>
        </Card>
        <h2 className="mt-2 text-xl font-bold">{t.cfgLimitsTitol}</h2>
        <Card className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {camp('antirebot_segons', t.cfgAntirebot)}
            {camp('dispositius_max', t.cfgDispositius)}
            {camp('pin_intents_max', t.cfgPinIntents)}
            {camp('pin_bloqueig_minuts', t.cfgPinBloqueig)}
          </div>
          <Interruptor etiqueta={t.cfgDesvincular} valor={cfg.formador_pot_desvincular} desactivat={ro || desant} onCanvi={(x) => void desa({ formador_pot_desvincular: x })} />
        </Card>
        <h2 className="mt-2 text-xl font-bold">{t.cfgAvisosTitol}</h2>
        <Card className="grid gap-4 sm:grid-cols-2">
          {camp('avis_max_caracters', t.cfgAvisMax)}
          {camp('nota_max_caracters', t.cfgNotaMax)}
          {camp('avis_dies_enrere', t.cfgAvisEnrere)}
          {camp('avis_dies_endavant', t.cfgAvisEndavant)}
          {camp('avis_max_dia', t.cfgAvisDia)}
        </Card>
        <h2 className="mt-2 text-xl font-bold">{t.cfgDadesTitol}</h2>
        <Card className="grid gap-4">
          {camp('retencio_mesos', t.cfgRetencio)}
          <Interruptor etiqueta={t.cfgPurga} ajuda={t.cfgPurgaAjuda} valor={cfg.purga_activa} desactivat={ro || desant} onCanvi={(x) => void desa({ purga_activa: x })} />
        </Card>
        {!ro ? (
          <div className="no-imprimir"><Button carregant={desant} onClick={desaForm}>{t.cfgDesa}</Button></div>
        ) : null}
        <p className="text-[13px] text-text2">{t.cfgSmtp}</p>
      </section>

      <div className="zona-impressio" aria-hidden="true">
        <h1 className="text-3xl font-bold">{t.qrImpTitol}</h1>
        <p className="mt-2 text-lg">{t.qrImpText}</p>
        <div className="qr-gran"><Qr text={enllacPorta(cfg.token_porta)} mida={480} etiqueta={t.cfgQrTitol} /></div>
        <p className="text-lg font-semibold">{cfg.nom_centre}</p>
        <img src={`${import.meta.env.BASE_URL}logo.png`} alt={ca.comu.logoAlt} className="logo-cartell" onError={(e) => { e.currentTarget.style.display = 'none' }} />
      </div>

      <Modal obert={regenera !== null} titol={regenera === 'pc' ? t.cfgRegeneraPc : t.cfgRegeneraQr} onTanca={() => setRegenera(null)}>
        <p className="mb-4 text-text2">{t.cfgRegeneraText}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secundari" onClick={() => setRegenera(null)}>{ca.comu.cancela}</Button>
          <Button variant="perill" onClick={() => void confirmaRegenera()}>{t.cfgRegeneraSi}</Button>
        </div>
      </Modal>
    </div>
  )
}

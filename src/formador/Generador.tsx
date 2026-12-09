import { useCallback, useEffect, useMemo, useState } from 'react'
import { ca } from '../i18n/ca'
import { descarregaCsv } from '../lib/csv'
import { descarregaXlsx, type CelXlsx } from '../lib/xlsx'
import { avuiIso, dataCurta } from '../lib/dates'
import { rpcFormador } from '../lib/api'
import { supabase } from '../lib/supabase'
import { Badge, Button, Card, CampData, DataTable, Empty, ErrorState, Field, Icona, Modal, Select, Spinner, Tabs, useToast } from '../ui'
import { useAuth } from './Auth'
import { missatge } from './calTipus'
import { Confirma } from './Confirma'
import { useCursos } from './Cursos'
import { useEstat } from './estat'
import {
  CATALEG, COLS_TOTALS, CONFIG_BASE, ENTITATS, ENTITATS_ADMIN, MAX_GRAFICS, MODELS, defectes, formata, ordreDe, titolColumna, titolCsv, valorCsv,
  type Config, type Def, type Entitat, type GraficCfg,
} from './informeCatalog'
import { GraficsInforme } from './GraficInforme'
import { agrupables, calculaGrafics, columnesGrafics, graficValid, mesurables } from './informeGrafics'
import { periodeDe } from './periode'

const g = ca.generador
type Resposta = { entitat: Entitat; columnes: string[]; files: Record<string, unknown>[]; total: number; truncat: boolean; confidencial: boolean; des: string | null; fins: string | null }
/** `taula` = columnes que es mostren; `grafics` = configuració dels gràfics en generar (les seves columnes poden no ser a la taula). */
type Resultat = Resposta & { subtitol: string; taula: string[]; grafics: GraficCfg[] }
type Plantilla = { id: string; nom: string; entitat: Entitat; config: Partial<Config>; compartida: boolean; formador_id: string }
type Fila = Record<string, unknown> & { __i: number }

const NUMERICS = new Set(['num', 'durada', 'saldo', 'pct'])
const ORDENABLES = new Set(['num', 'durada', 'saldo', 'pct', 'data', 'dataHora'])
const ENTITATS_AMB_PERIODE: Entitat[] = ['marcatges', 'incidencies', 'avisos']
const CATEGORIQUES = new Set(['estat', 'origen', 'tipusMarca', 'incidencia', 'categoria', 'estatDisp', 'estatAvis', 'rol', 'bool'])
const MAX_FILES = 5000

/** Generador d'informes (fases A, B i C): entitat + filtres + columnes + gràfics → taula amb ordre, filtre, impressió, CSV i Excel. */
export default function Generador() {
  const { cursos, cursId, curs } = useCursos()
  const { formador, esAdmin } = useAuth()
  const avisa = useToast()
  const [cfgDesat, setCfg] = useEstat<Config>('generador.cfg', { ...CONFIG_BASE, columnes: defectes('alumnes') })
  const c: Config = useMemo(() => ({ ...CONFIG_BASE, ...cfgDesat }), [cfgDesat])
  const set = (p: Partial<Config>) => setCfg({ ...c, ...p })

  const entitatsDisp = useMemo(() => ENTITATS.filter((e) => esAdmin || !ENTITATS_ADMIN.includes(e)), [esAdmin])
  const [res, setRes] = useState<Resultat | null>(null)
  const [error, setError] = useState('')
  const [carrega, setCarrega] = useState(false)
  const [avisPin, setAvisPin] = useState(false)

  // ---------- Plantilles ----------
  const [plantilles, setPlantilles] = useState<Plantilla[]>([])
  const [errPl, setErrPl] = useState(false)
  const [triada, setTriada] = useState('')
  const [desant, setDesant] = useState(false)
  const [nomPl, setNomPl] = useState('')
  const [esborrant, setEsborrant] = useState(false)
  const carregaPl = useCallback(async () => {
    const { data, error: e } = await supabase.from('informe_plantilles').select('id,nom,entitat,config,compartida,formador_id').order('nom')
    if (e) { setErrPl(true); return }
    setErrPl(false)
    setPlantilles((data ?? []) as Plantilla[])
  }, [])
  useEffect(() => { void carregaPl() }, [carregaPl])

  const aplica = (conf: Partial<Config> & { entitat: Entitat }) => {
    const valides = new Set(CATALEG[conf.entitat].map((x) => x.clau))
    const cols = (conf.columnes ?? []).filter((k) => valides.has(k))
    const grafics = (conf.grafics ?? []).filter((x) => graficValid(conf.entitat, x)).slice(0, MAX_GRAFICS)
    setCfg({ ...CONFIG_BASE, ...conf, columnes: cols.length ? cols : defectes(conf.entitat), grafics })
    setRes(null)
    setError('')
  }
  const triaPlantilla = (v: string) => {
    setTriada(v)
    const [tipus, id] = [v.slice(0, 1), v.slice(2)]
    if (tipus === 'm') { const m = MODELS.find((x) => x.id === id); if (m) aplica(m.config) }
    if (tipus === 'p') { const p = plantilles.find((x) => x.id === id); if (p) aplica({ ...p.config, entitat: p.entitat }) }
  }
  const plantillaTriada = triada.startsWith('p:') ? plantilles.find((x) => x.id === triada.slice(2)) : undefined
  const potEsborrar = !!plantillaTriada && (plantillaTriada.formador_id === formador?.id || esAdmin)
  const plantillesVisibles = useMemo(() => plantilles.filter((p) => entitatsDisp.includes(p.entitat)), [plantilles, entitatsDisp])
  const modelsVisibles = useMemo(() => MODELS.filter((m) => entitatsDisp.includes(m.config.entitat)), [entitatsDisp])
  const comparteix = async (valor: boolean) => {
    if (!plantillaTriada) return
    try {
      await rpcFormador('f_informe_plantilla_compartir', { p_id: plantillaTriada.id, p_compartida: valor })
      await carregaPl()
      avisa('ok', valor ? g.plantillaCompartida : g.plantillaNoCompartida)
    } catch (e) {
      avisa('er', missatge(e, g.errorCompartir))
    }
  }

  const desaPlantilla = async () => {
    try {
      await rpcFormador('f_informe_plantilla_desar', { p_nom: nomPl, p_entitat: c.entitat, p_config: c })
      setDesant(false)
      setNomPl('')
      await carregaPl()
      avisa('ok', g.plantillaDesada)
    } catch (e) {
      avisa('er', missatge(e, ca.comu.errorGeneric))
    }
  }
  const esborraPlantilla = async () => {
    if (!plantillaTriada) return
    try {
      await rpcFormador('f_informe_plantilla_esborrar', { p_id: plantillaTriada.id })
      setEsborrant(false)
      setTriada('')
      await carregaPl()
      avisa('ok', g.plantillaEsborrada)
    } catch (e) {
      avisa('er', missatge(e, ca.comu.errorGeneric))
    }
  }

  // ---------- Configuració ----------
  const defs = CATALEG[c.entitat]
  const grups = useMemo(() => [...new Set(defs.map((d) => d.grup))], [defs])
  const triades = new Set(c.columnes)
  const alterna = (k: string) => {
    const n = new Set(triades)
    if (n.has(k)) n.delete(k)
    else n.add(k)
    set({ columnes: defs.filter((d) => n.has(d.clau)).map((d) => d.clau) }) // sempre en l'ordre del catàleg
  }
  const canviaEntitat = (e: string) => {
    const ent = e as Entitat
    setCfg({
      ...c, entitat: ent, columnes: defectes(ent), estat: 'tots', tipus: '', origen: '', preset: 'curs', actiu: '', estatDisp: '', estatAvis: '', categoria: '', grafics: [],
      ambit: ent === 'cursos' && c.ambit === 'sense' ? 'tots' : c.ambit,
    })
    setRes(null)
    setError('')
  }
  // Les columnes dels gràfics també es demanen al servidor, encara que no surtin a la taula
  const graficsValids = useMemo(() => c.grafics.filter((x) => graficValid(c.entitat, x)), [c.grafics, c.entitat])
  const columnesDemanades = useMemo(() => {
    const extra = columnesGrafics(graficsValids).filter((k) => !c.columnes.includes(k))
    return [...c.columnes, ...extra]
  }, [c.columnes, graficsValids])
  const hiHaTotals = c.entitat === 'alumnes' && columnesDemanades.some((k) => COLS_TOTALS.has(k))
  const mostraPeriode = ENTITATS_AMB_PERIODE.includes(c.entitat) || hiHaTotals
  const senseFiltreAmbit = c.entitat === 'formadors'
  const hiHaPin = c.entitat === 'alumnes' && triades.has('pin')
  const invertit = mostraPeriode && c.preset === 'mida' && c.des !== '' && c.fins !== '' && c.des > c.fins
  const senseTriats = !senseFiltreAmbit && c.ambit === 'triats' && c.triats.length === 0
  const bloquejat = c.columnes.length === 0 || invertit || senseTriats

  const afegeixGrafic = () => {
    const defs0 = agrupables(c.entitat)
    const triat = defs0.find((d) => CATEGORIQUES.has(d.tipus) && d.tipus !== 'bool') ?? defs0.find((d) => d.clau === 'curs') ?? defs0[0]
    if (!triat) return
    set({ grafics: [...c.grafics, { tipus: 'barres', agrupa: triat.clau, mesura: 'comptar' }] })
  }
  const canviaGrafic = (i: number, p: Partial<GraficCfg>) => set({ grafics: c.grafics.map((x, j) => (j === i ? { ...x, ...p } : x)) })
  const canviaMesura = (i: number, mesura: GraficCfg['mesura']) => {
    const col = mesurables(c.entitat)[0]?.clau
    canviaGrafic(i, mesura === 'comptar' ? { mesura, columna: undefined } : { mesura, columna: c.grafics[i].columna ?? col, ...(mesura === 'mitjana' ? { tipus: 'barres' as const } : {}) })
  }

  const filtres = () => {
    const f: Record<string, unknown> = {}
    if (!senseFiltreAmbit) {
      if (c.ambit === 'actiu' && cursId) f.cursos = [cursId]
      if (c.ambit === 'triats') f.cursos = c.triats
      if (c.ambit === 'sense') f.sense_curs = true
    }
    if (c.entitat === 'alumnes' && c.estat !== 'tots') f.estat = c.estat
    if (mostraPeriode) {
      const p = periodeDe(c.preset, c.des, c.fins)
      if (p.des) f.des = p.des
      if (p.fins) f.fins = p.fins
    }
    if (c.entitat === 'marcatges') { if (c.origen) f.origen = c.origen; if (c.tipus) f.tipus = c.tipus; if (c.anulats) f.incloure_anulats = true }
    if (c.entitat === 'incidencies' && c.tipus) f.tipus = c.tipus
    if (c.entitat === 'avisos') { if (c.estatAvis) f.estat_avis = c.estatAvis; if (c.categoria) f.categoria = c.categoria }
    if (c.entitat === 'dispositius') { if (c.estatDisp) f.estat_disp = c.estatDisp; if (c.estat !== 'tots') f.estat = c.estat }
    if ((c.entitat === 'cursos' || c.entitat === 'formadors') && c.actiu) f.actiu = c.actiu
    return f
  }
  const textAmbit = () => {
    if (senseFiltreAmbit) return ''
    if (c.ambit === 'tots' || (c.ambit === 'actiu' && !cursId)) return g.ambitTots
    if (c.ambit === 'sense') return g.ambitSense
    if (c.ambit === 'actiu') return `${g.ambit}: ${curs?.nom ?? ''}`
    return `${g.ambit}: ${cursos.filter((x) => c.triats.includes(x.id)).map((x) => x.nom).join(', ')}`
  }

  const genera = async (confirmat = false) => {
    if (bloquejat) return
    if (hiHaPin && !confirmat) { setAvisPin(true); return }
    setAvisPin(false)
    setCarrega(true)
    setError('')
    try {
      const r = await rpcFormador<Resposta>('f_informe', { p_entitat: c.entitat, p_columnes: columnesDemanades, p_filtres: filtres() })
      const periode = r.des || r.fins ? g.periodeAplicat(r.des ? dataCurta(r.des) : '…', dataCurta(r.fins ?? avuiIso())) : ''
      setRes({ ...r, subtitol: [textAmbit(), periode].filter(Boolean).join(' · '), taula: [...c.columnes], grafics: graficsValids })
    } catch (e) {
      setRes(null)
      const m = missatge(e, g.errorGenera)
      setError(/desconeguda/i.test(m) ? g.errorEntitat : m)
    } finally {
      setCarrega(false)
    }
  }

  // ---------- Resultat ----------
  const files = useMemo<Fila[]>(() => (res ? res.files.map((f, i) => ({ ...f, __i: i })) : []), [res])
  const defsRes = useMemo<Def[]>(() => (res ? res.taula.map((k) => CATALEG[res.entitat].find((d) => d.clau === k)).filter((d): d is Def => !!d) : []), [res])

  const graficsCalc = useMemo(() => (res ? calculaGrafics({ entitat: res.entitat, grafics: res.grafics }, res.files) : []), [res])

  const nomFitxer = (ext: string) => {
    if (!res) return ''
    return ['Informe', res.entitat[0].toUpperCase() + res.entitat.slice(1), res.confidencial ? 'Confidencial' : null, avuiIso()].filter(Boolean).join('.') + `.${ext}`
  }

  const exportaExcel = async (visibles: Fila[]) => {
    if (!res) return
    const cel = (d: Def, v: unknown): CelXlsx => {
      if (v === null || v === undefined || v === '') return null
      if (d.tipus === 'num' || d.tipus === 'durada' || d.tipus === 'saldo' || d.tipus === 'pct') return Number(v)
      if (d.tipus === 'data') return { data: String(v) }
      if (d.tipus === 'dataHora') return { dataHora: String(v) }
      return formata(d.tipus, v)
    }
    const ara = new Date()
    try {
      await descarregaXlsx(nomFitxer('xlsx'), [
        { nom: g.excelFull, capcalera: defsRes.map((d) => titolCsv(d.tipus, titolColumna(res.entitat, d.clau))), files: visibles.map((f) => defsRes.map((d) => cel(d, f[d.clau]))) },
        { nom: g.excelInfo, filtre: false, capcalera: [g.excelCamp, g.excelValor], files: [
          [g.excelInforme, `${g.entitats[res.entitat]} · ${ca.impressio.titols.informe}`],
          [g.filtres, res.subtitol],
          [g.excelFiles, visibles.length],
          [g.excelGenerat, ca.impressio.generat(dataCurta(avuiIso()), ara.toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }))],
          ...(res.confidencial ? [[g.confidencial, ca.impressio.confidencialText]] : []),
        ] },
      ])
      avisa('ok', g.excelFet)
    } catch {
      avisa('er', ca.comu.errorGeneric)
    }
  }

  const exportaCsv = (visibles: Fila[]) => {
    if (!res) return
    const cap = defsRes.map((d) => titolCsv(d.tipus, titolColumna(res.entitat, d.clau)))
    const lin = visibles.map((f) => defsRes.map((d) => valorCsv(d.tipus, f[d.clau])))
    descarregaCsv(nomFitxer('csv'), cap, lin)
    avisa('ok', g.csvFet)
  }

  const labelPeriode = (p: Config['preset']) =>
    p === 'curs' ? (c.entitat === 'alumnes' ? g.pCursAlumnes : c.entitat === 'marcatges' ? g.pCursMarcatges : g.pCursIncidencies)
      : p === 'mes' ? g.pMes : p === 'mesAnt' ? g.pMesAnt : g.pAMida

  return (
    <div className="grid gap-4">
      <p className="text-text2">{g.ajuda}</p>

      <Card>
        <h2 className="mb-3 text-lg font-bold">{g.plantilles}</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[14rem] flex-1">
          <Select etiqueta={g.plantillaTria} value={triada} onChange={(e) => triaPlantilla(e.target.value)}>
            <option value="">{g.plantillaTria}</option>
            <optgroup label={g.models}>{modelsVisibles.map((m) => <option key={m.id} value={`m:${m.id}`}>{m.nom}</option>)}</optgroup>
            {plantillesVisibles.some((p) => p.formador_id === formador?.id) ? (
              <optgroup label={g.meves}>{plantillesVisibles.filter((p) => p.formador_id === formador?.id).map((p) => <option key={p.id} value={`p:${p.id}`}>{p.nom}{p.compartida ? ` · ${g.compartidaEtiqueta}` : ''}</option>)}</optgroup>
            ) : null}
            {plantillesVisibles.some((p) => p.formador_id !== formador?.id) ? (
              <optgroup label={g.compartides}>{plantillesVisibles.filter((p) => p.formador_id !== formador?.id).map((p) => <option key={p.id} value={`p:${p.id}`}>{p.nom}</option>)}</optgroup>
            ) : null}
          </Select>
          </div>
          <Button variant="secundari" disabled={bloquejat || errPl} onClick={() => { setNomPl(plantillaTriada?.nom ?? ''); setDesant(true) }}>{g.desaPlantilla}</Button>
          {esAdmin && plantillaTriada ? (
            <Button variant="secundari" onClick={() => void comparteix(!plantillaTriada.compartida)}>
              <Icona nom="comparteix" className="mr-2 h-4 w-4" />{plantillaTriada.compartida ? g.deixaCompartir : g.comparteix}
            </Button>
          ) : null}
          <Button variant="perill" disabled={!potEsborrar} onClick={() => setEsborrant(true)}>{g.esborraPlantilla}</Button>
        </div>
        {errPl ? <p className="mt-2 text-[13px] text-text2">{g.errorPlantilles}</p> : null}
      </Card>

      <Card>
        <div className="mb-4 grid gap-2">
          <span className="text-[15px] font-semibold">{g.entitat}</span>
          <div className="overflow-x-auto">
            <Tabs pestanyes={entitatsDisp.map((e) => ({ id: e, etiqueta: g.entitats[e] }))} actiu={c.entitat} onCanvi={canviaEntitat} />
          </div>
        </div>

        <h2 className="mb-2 text-lg font-bold">{g.filtres}</h2>
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {senseFiltreAmbit ? null : (
            <Select etiqueta={g.ambit} value={c.ambit} onChange={(e) => set({ ambit: e.target.value as Config['ambit'] })}>
              <option value="actiu">{g.ambitActiu}{curs ? ` (${curs.nom})` : ''}</option>
              <option value="tots">{g.ambitTots}</option>
              <option value="triats">{g.ambitTriats}</option>
              {c.entitat === 'cursos' ? null : <option value="sense">{g.ambitSense}</option>}
            </Select>
          )}
          {c.entitat === 'cursos' || c.entitat === 'formadors' ? (
            <Select etiqueta={g.estatCurs} value={c.actiu} onChange={(e) => set({ actiu: e.target.value as Config['actiu'] })}>
              <option value="">{g.actiuTots}</option><option value="si">{g.actiuSi}</option><option value="no">{g.actiuNo}</option>
            </Select>
          ) : null}
          {c.entitat === 'avisos' ? (
            <>
              <Select etiqueta={g.estatAvis} value={c.estatAvis} onChange={(e) => set({ estatAvis: e.target.value as Config['estatAvis'] })}>
                <option value="">{g.avisTots}</option><option value="nou">{g.avisNou}</option><option value="revisat">{g.avisRev}</option>
              </Select>
              <Select etiqueta={g.categoria} value={c.categoria} onChange={(e) => set({ categoria: e.target.value })}>
                <option value="">{g.categoriaTotes}</option>
                {Object.entries(g.catLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </>
          ) : null}
          {c.entitat === 'dispositius' ? (
            <>
              <Select etiqueta={g.estatDisp} value={c.estatDisp} onChange={(e) => set({ estatDisp: e.target.value as Config['estatDisp'] })}>
                <option value="">{g.dispTots}</option><option value="actiu">{g.dispActiu}</option><option value="desvinculat">{g.dispDesv}</option>
              </Select>
              <Select etiqueta={g.estat} value={c.estat} onChange={(e) => set({ estat: e.target.value as Config['estat'] })}>
                <option value="tots">{g.estatTots}</option><option value="actiu">{g.estatActiu}</option><option value="baixa">{g.estatBaixa}</option>
              </Select>
            </>
          ) : null}
          {c.entitat === 'alumnes' ? (
            <Select etiqueta={g.estat} value={c.estat} onChange={(e) => set({ estat: e.target.value as Config['estat'] })}>
              <option value="tots">{g.estatTots}</option><option value="actiu">{g.estatActiu}</option><option value="baixa">{g.estatBaixa}</option>
            </Select>
          ) : null}
          {c.entitat === 'marcatges' ? (
            <>
              <Select etiqueta={g.origen} value={c.origen} onChange={(e) => set({ origen: e.target.value })}>
                <option value="">{g.origenTots}</option>
                {Object.entries(g.origenLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              <Select etiqueta={g.tipusMarca} value={c.tipus} onChange={(e) => set({ tipus: e.target.value })}>
                <option value="">{g.tipusTots}</option>
                {Object.entries(g.tipusLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </>
          ) : null}
          {c.entitat === 'incidencies' ? (
            <Select etiqueta={g.tipusIncidencia} value={c.tipus} onChange={(e) => set({ tipus: e.target.value })}>
              <option value="">{g.tipusTots}</option>
              {Object.entries(g.incLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          ) : null}
        </div>
        {!senseFiltreAmbit && c.ambit === 'actiu' && !cursId ? <p className="mt-2 text-[13px] text-text2">{g.capCursActiu}</p> : null}
        {!senseFiltreAmbit && c.ambit === 'triats' ? (
          <fieldset className="mt-3 grid gap-1">
            <legend className="sr-only">{g.ambitTriats}</legend>
            <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {cursos.map((x) => (
                <label key={x.id} className="flex min-h-10 cursor-pointer items-center gap-2 text-[15px]">
                  <input type="checkbox" className="size-5" checked={c.triats.includes(x.id)}
                    onChange={() => set({ triats: c.triats.includes(x.id) ? c.triats.filter((y) => y !== x.id) : [...c.triats, x.id] })} />
                  {x.nom}{x.actiu ? '' : ' (inactiu)'}
                </label>
              ))}
            </div>
            {senseTriats ? <p className="text-[13px] font-semibold text-er-fg">{g.triaCurs}</p> : null}
          </fieldset>
        ) : null}

        {mostraPeriode ? (
          <div className="mt-3 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select etiqueta={g.periode} value={c.preset} onChange={(e) => set({ preset: e.target.value as Config['preset'] })} ajuda={c.entitat === 'alumnes' ? g.periodeAjuda : c.entitat === 'avisos' ? g.periodeAvisos : undefined}>
              {(['curs', 'mes', 'mesAnt', 'mida'] as const).map((p) => <option key={p} value={p}>{labelPeriode(p)}</option>)}
            </Select>
            {c.preset === 'mida' ? (
              <>
                <CampData etiqueta={g.des} valor={c.des} onCanvi={(v) => set({ des: v })} />
                <CampData etiqueta={g.fins} valor={c.fins} onCanvi={(v) => set({ fins: v })} error={invertit ? ca.informes.datesInvertides : undefined} />
              </>
            ) : null}
          </div>
        ) : null}
        {c.entitat === 'marcatges' ? (
          <label className="mt-3 inline-flex min-h-10 items-center gap-2 text-[15px]">
            <input type="checkbox" className="size-5" checked={c.anulats} onChange={(e) => set({ anulats: e.target.checked })} />
            {g.anulats}
          </label>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{g.columnes}</h2>
          <div className="flex gap-2">
            <Button variant="fantasma" mida="petit" onClick={() => set({ columnes: defs.map((d) => d.clau) })}>{g.totes}</Button>
            <Button variant="fantasma" mida="petit" onClick={() => set({ columnes: [] })}>{g.cap}</Button>
            <Button variant="fantasma" mida="petit" onClick={() => set({ columnes: defectes(c.entitat) })}>{g.perDefecte}</Button>
          </div>
        </div>
        <div className="mt-2 grid gap-4">
          {grups.map((gr) => (
            <fieldset key={gr} className="grid gap-1">
              <legend className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-text2">{g.grups[gr]}</legend>
              <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
                {defs.filter((d) => d.grup === gr).map((d) => (
                  <label key={d.clau} className="flex min-h-10 cursor-pointer items-center gap-2 text-[15px]">
                    <input type="checkbox" className="size-5" checked={triades.has(d.clau)} onChange={() => alterna(d.clau)} />
                    <span>{titolColumna(c.entitat, d.clau)}</span>
                    {d.sensible ? <Badge to="er">{g.sensible}</Badge> : null}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        {c.columnes.length === 0 ? <p className="mt-2 text-[13px] font-semibold text-er-fg">{g.capColumna}</p> : null}
        {hiHaPin ? <p className="mt-3 rounded-xl border border-er-vora bg-er-bg p-3 text-[14px] text-er-fg">{g.pinColumnaAvis}</p> : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{g.grafics}</h2>
          <Button variant="fantasma" mida="petit" disabled={c.grafics.length >= MAX_GRAFICS || agrupables(c.entitat).length === 0} onClick={afegeixGrafic}>
            <Icona nom="mes" className="mr-1.5 h-4 w-4" />{g.afegeixGrafic}
          </Button>
        </div>
        <p className="mt-1 text-[13px] text-text2">{g.graficsAjuda}</p>
        <ul className="mt-2 grid gap-3">
          {c.grafics.map((x, i) => (
            <li key={i} className="grid items-end gap-3 rounded-xl border border-vora p-3 sm:grid-cols-2 lg:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
              <Select etiqueta={g.graficTipus} value={x.tipus} onChange={(e) => canviaGrafic(i, { tipus: e.target.value as GraficCfg['tipus'] })}>
                <option value="barres">{g.gBarres}</option>
                <option value="pastis" disabled={x.mesura === 'mitjana'}>{g.gPastis}</option>
                <option value="anell" disabled={x.mesura === 'mitjana'}>{g.gAnell}</option>
              </Select>
              <Select etiqueta={g.graficAgrupa} value={x.agrupa} onChange={(e) => canviaGrafic(i, { agrupa: e.target.value })}>
                {agrupables(c.entitat).map((d) => <option key={d.clau} value={d.clau}>{titolColumna(c.entitat, d.clau)}</option>)}
              </Select>
              <Select etiqueta={g.graficMesura} value={x.mesura} onChange={(e) => canviaMesura(i, e.target.value as GraficCfg['mesura'])}>
                <option value="comptar">{g.mComptar}</option>
                {mesurables(c.entitat).length ? <option value="suma">{g.mSuma}</option> : null}
                {mesurables(c.entitat).length ? <option value="mitjana">{g.mMitjana}</option> : null}
              </Select>
              {x.mesura === 'comptar' ? <span className="hidden lg:block" /> : (
                <Select etiqueta={g.graficColumna} value={x.columna ?? ''} onChange={(e) => canviaGrafic(i, { columna: e.target.value })}>
                  {mesurables(c.entitat).map((d) => <option key={d.clau} value={d.clau}>{titolColumna(c.entitat, d.clau)}</option>)}
                </Select>
              )}
              <Button variant="fantasma" mida="petit" aria-label={`${g.treuGrafic} ${i + 1}`} onClick={() => set({ grafics: c.grafics.filter((_, j) => j !== i) })}>
                <Icona nom="tanca" className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>

        <div className="mt-5">
          <Button carregant={carrega} disabled={bloquejat} onClick={() => void genera()}>{carrega ? g.generant : g.genera}</Button>
        </div>
      </Card>

      {error ? <ErrorState titol={g.errorGenera} detall={error} onReintenta={() => void genera()} /> : null}
      {carrega && !res ? <Spinner etiqueta={g.generant} /> : null}

      {res ? (
        <section className="grid gap-3" aria-live="polite">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold">{g.resultat}</h2>
            <span className="text-[14px] text-text2">{g.files(res.total)} · {res.subtitol}</span>
            {res.confidencial ? <Badge to="er">{g.confidencial}</Badge> : null}
          </div>
          {res.truncat ? <p className="rounded-xl border border-av-vora bg-av-bg p-3 text-[14px] text-av-fg">{g.truncat(MAX_FILES)}</p> : null}
          {res.confidencial ? <p className="text-[13px] text-er-fg">{ca.impressio.confidencialText}</p> : null}
          {files.length > 0 && graficsCalc.length > 0 ? <GraficsInforme grafics={graficsCalc} /> : null}
          {files.length === 0 ? <Empty titol={g.buit} text={g.buitText} /> : (
            <DataTable<Fila>
              files={files}
              id={(f) => String(f.__i)}
              etiqueta={g.resultat}
              imprimible={{ titol: `${g.entitats[res.entitat]} · ${ca.impressio.titols.informe}`, subtitol: res.subtitol, confidencial: res.confidencial, grafics: graficsCalc.length ? <GraficsInforme grafics={graficsCalc} /> : undefined }}
              accionsBarra={(visibles) => (
                <>
                  <Button variant="secundari" mida="petit" disabled={visibles.length === 0} onClick={() => void exportaExcel(visibles)}><Icona nom="excel" className="mr-1.5 h-4 w-4" />{g.exportaExcel}</Button>
                  <Button variant="secundari" mida="petit" disabled={visibles.length === 0} onClick={() => exportaCsv(visibles)}>{g.exportaCsv}</Button>
                </>
              )}
              columnes={defsRes.map((d) => ({
                clau: d.clau,
                titol: titolColumna(res.entitat, d.clau),
                dreta: NUMERICS.has(d.tipus),
                valor: (f: Fila) => formata(d.tipus, f[d.clau]),
                ordre: ORDENABLES.has(d.tipus) ? (f: Fila) => ordreDe(d.tipus, f[d.clau]) : undefined,
                cel: (f: Fila) => <span className={NUMERICS.has(d.tipus) || d.clau === 'pin' ? 'hora' : ''}>{formata(d.tipus, f[d.clau]) || '—'}</span>,
              }))}
            />
          )}
        </section>
      ) : null}

      <Modal obert={avisPin} titol={g.pinAvisTitol} onTanca={() => setAvisPin(false)}>
        <p className="mb-4 text-text2">{g.pinAvis}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secundari" onClick={() => setAvisPin(false)}>{ca.comu.cancela}</Button>
          <Button variant="perill" onClick={() => void genera(true)}>{g.pinAvisSi}</Button>
        </div>
      </Modal>
      <Modal obert={desant} titol={g.desaPlantilla} onTanca={() => setDesant(false)}>
        <Field etiqueta={g.nomPlantilla} value={nomPl} onChange={(e) => setNomPl(e.target.value)} maxLength={60} />
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="secundari" onClick={() => setDesant(false)}>{ca.comu.cancela}</Button>
          <Button disabled={nomPl.trim().length < 2} onClick={() => void desaPlantilla()}>{g.desa}</Button>
        </div>
      </Modal>
      <Confirma obert={esborrant} titol={g.esborraPlantilla} text={g.esborraText(plantillaTriada?.nom ?? '')} si={g.esborraPlantilla} onSi={() => void esborraPlantilla()} onNo={() => setEsborrant(false)} />
    </div>
  )
}

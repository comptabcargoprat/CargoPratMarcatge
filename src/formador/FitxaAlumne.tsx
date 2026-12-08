import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { avuiIso, dataCurta, hhmm, momentMadrid } from '../lib/dates'
import { data as formataData, durada, saldo } from '../lib/format'
import { supabase } from '../lib/supabase'
import { Badge, Button, Card, CampData, DataTable, Empty, ErrorState, Field, Icona, Modal, Select, Spinner, Stat, Tabs, useToast } from '../ui'
import type { To } from '../ui/Badge'
import { useAuth } from './Auth'
import { AccionsAlumne } from './AlumneForms'
import { COLS_EXCEPCIO, COLS_FESTIU, COLS_PERIODE, missatge, type Excepcio, type Festiu, type Periode } from './calTipus'
import { FitxaGuia } from './GraficsGuia'
import { useCursos } from './Cursos'
import { useEstat } from './estat'
import { MotiuCamp } from './MotiuCamp'
import { useNotaMax } from './notaMax'
import { periodeDe, type Preset } from './periode'

type Alumne = { id: string; curs_id: string | null; num: number; nom: string; estat: 'actiu' | 'baixa'; sense_acces: boolean; data_inici: string | null; data_baixa: string | null }
type Tot = {
  dies_lectius: number; dies_assistits: number; faltes: number; faltes_avisades: number; faltes_sense_avis: number
  dies_sense_sortida: number; minuts_esperats: number; minuts_ordinaris: number; saldo_minuts: number
  minuts_ampliats: number; pct_assistencia: number
}
type Marca = { id: number; tipus: 'ENTRADA' | 'SORTIDA'; hora: string; origen: string; equip?: string | null }
type MarcaAvis = { tipus: 'ENTRADA' | 'SORTIDA'; hora: string }
type Dia = {
  dia: string; lectiu: boolean; tipus: string; motiu: string; hora_inici: string | null; hora_fi: string | null
  minuts_esperats: number; tancat: boolean; assistit: boolean; sense_sortida: boolean; en_curs: boolean
  minuts_ordinaris: number; minuts_ampliats: number; saldo_minuts: number | null; avisos: number; marques: Marca[]
}
type Avis = {
  id: string; data: string; categoria: string; comentari: string | null; marca_indicada: 'ENTRADA' | 'SORTIDA' | null
  hora_indicada: string | null; estat: 'nou' | 'revisat'; nota_formador: string | null; creat_el: string
}
type Disp = { id: string; info: string | null; estat: 'actiu' | 'desvinculat'; vinculat_el: string; ultim_us: string; desvinculat_el: string | null; desvinculat_motiu: string | null }
type Event = { id: number; event: 'vinculat' | 'substituit' | 'desvinculat'; quan: string; detall: string | null }
type Accio = { tipus: 'nou' | 'edita' | 'anula'; id?: number }

const t = ca.fitxa
const horaMadrid = (iso: string) =>
  new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))

/** Sessions lectives des de l'inici de l'alumne fins al final del curs (mateixes regles que el calendari del servidor). */
function contaSessions(p: Periode[], f: Festiu[], e: Excepcio[], ini: string | null): number {
  if (p.length === 0) return 0
  const iniCurs = p.reduce((m, x) => (x.data_inici < m ? x.data_inici : m), p[0].data_inici)
  const fiCurs = p.reduce((m, x) => (x.data_fi > m ? x.data_fi : m), p[0].data_fi)
  const desde = ini && ini > iniCurs ? ini : iniCurs
  const festius = new Set(f.map((x) => x.data))
  const excepcions = new Set(e.map((x) => x.data))
  let n = 0
  for (const d = new Date(`${desde}T00:00:00Z`); d.toISOString().slice(0, 10) <= fiCurs; d.setUTCDate(d.getUTCDate() + 1)) {
    const dia = d.toISOString().slice(0, 10)
    if (festius.has(dia)) continue
    if (excepcions.has(dia)) { n++; continue }
    const dow = ((d.getUTCDay() + 6) % 7) + 1
    if (p.some((x) => dia >= x.data_inici && dia <= x.data_fi && x.dies_setmana.includes(dow))) n++
  }
  return n
}
const dataHora = (iso: string) =>
  new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso))

function estatDia(d: Dia): { to: To; text: string } {
  if (!d.lectiu) return d.tipus === 'festiu' ? { to: 'er', text: ca.alumne.estFestiu(d.motiu) } : { to: 'ne', text: ca.alumne.estNoLectiu(d.motiu) }
  if (d.sense_sortida) return { to: 'pe', text: ca.alumne.estSenseSortida }
  if (d.en_curs) return { to: 'in', text: ca.alumne.estEnCurs }
  if (d.tancat && d.assistit) return { to: 'ok', text: ca.alumne.estAssistit }
  if (d.tancat) return d.avisos > 0 ? { to: 'av', text: ca.alumne.estFaltaAvisada } : { to: 'er', text: ca.alumne.estFalta }
  return { to: 'ne', text: ca.alumne.estLectiu }
}

/** F3 · Fitxa de l'alumne: resum, calendari amb correccions, avisos i dispositius. */
export default function FitxaAlumne() {
  const { id = '' } = useParams()
  const navega = useNavigate()
  const { esAdmin } = useAuth()
  const { cursos } = useCursos()
  const avisa = useToast()
  const NOTA_MAX = useNotaMax()

  const [alumne, setAlumne] = useState<Alumne | null>(null)
  const [potDesvincular, setPotDesvincular] = useState(false)
  const [resum, setResum] = useState<Tot | null>(null)
  const [avisos, setAvisos] = useState<Avis[]>([])
  const [disps, setDisps] = useState<Disp[]>([])
  const [events, setEvents] = useState<Event[]>([])
  const [marcaDeAvis, setMarcaDeAvis] = useState<Record<string, MarcaAvis>>({})
  const [error, setError] = useState('')
  const [noExisteix, setNoExisteix] = useState(false)
  const [pestanya, setPestanya] = useEstat('fitxa.pestanya', 'resum')
  const [pPreset, setPPreset] = useEstat<Preset>('fitxa.resum.preset', 'curs')
  const [pDes, setPDes] = useEstat<string>('fitxa.resum.des', '')
  const [pFins, setPFins] = useEstat<string>('fitxa.resum.fins', '')
  const pInvertit = pPreset === 'mida' && pDes !== '' && pFins !== '' && pDes > pFins
  const [totalSessions, setTotalSessions] = useState<number | null>(null)

  // Calendari
  const [off, setOff] = useEstat(`fitxa.mes.${id}`, 0)
  const [dies, setDies] = useState<Dia[] | null>(null)
  const [errDies, setErrDies] = useState('')

  // Correcció de marques
  const [diaCorr, setDiaCorr] = useState<string | null>(null)
  const [marquesDia, setMarquesDia] = useState<Marca[] | null>(null)
  const [accio, setAccio] = useState<Accio | null>(null)
  const [fTipus, setFTipus] = useState<'ENTRADA' | 'SORTIDA'>('ENTRADA')
  const [fHora, setFHora] = useState('')
  const [fMotiu, setFMotiu] = useState('')
  const [fAvis, setFAvis] = useState<string | null>(null)
  const [errCorr, setErrCorr] = useState('')
  const [desant, setDesant] = useState(false)

  // Revisió d'avisos i desvinculació
  const [revisa, setRevisa] = useState<Avis | null>(null)
  const [nota, setNota] = useState('')
  const [desvincula, setDesvincula] = useState<Disp | null>(null)
  const [motiuDesv, setMotiuDesv] = useState('')
  const [errAcc, setErrAcc] = useState('')

  const avuiMes = new Date()
  const mesBase = new Date(Date.UTC(avuiMes.getFullYear(), avuiMes.getMonth() + off, 1))
  const des = mesBase.toISOString().slice(0, 10)
  const fins = new Date(Date.UTC(mesBase.getUTCFullYear(), mesBase.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)
  const titolMes = new Intl.DateTimeFormat('ca-ES', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(mesBase)

  const carregaBase = useCallback(async () => {
    try {
      const [a, c, v, d, e, r, ma] = await Promise.all([
        supabase.from('alumnes').select('id,curs_id,num,nom,estat,sense_acces,data_inici,data_baixa').eq('id', id).maybeSingle(),
        supabase.from('config').select('formador_pot_desvincular').eq('id', 1).maybeSingle(),
        supabase.from('avisos').select('id,data,categoria,comentari,marca_indicada,hora_indicada,estat,nota_formador,creat_el').eq('alumne_id', id).order('data', { ascending: false }).order('creat_el', { ascending: false }),
        supabase.from('dispositius').select('id,info,estat,vinculat_el,ultim_us,desvinculat_el,desvinculat_motiu').eq('alumne_id', id).order('vinculat_el', { ascending: false }),
        supabase.from('dispositiu_events').select('id,event,quan,detall').eq('alumne_id', id).order('quan', { ascending: false }).limit(50),
        rpcFormador<{ totals: Tot }>('f_resum_alumne', { p_alumne: id, p_des: periodeDe(pInvertit ? 'curs' : pPreset, pDes, pFins).des, p_fins: periodeDe(pInvertit ? 'curs' : pPreset, pDes, pFins).fins }),
        supabase.from('fitxatges').select('avis_id,tipus,moment').eq('alumne_id', id).eq('anulat', false).not('avis_id', 'is', null),
      ])
      for (const x of [a, c, v, d, e]) if (x.error) throw x.error
      if (!a.data) {
        setNoExisteix(true)
        return
      }
      const al = a.data as Alumne
      setAlumne(al)
      // Marques creades a partir d'un avís (és un afegit: si no es pot llegir, la resta es mostra igualment)
      if (!ma.error) setMarcaDeAvis(Object.fromEntries((ma.data as { avis_id: string; tipus: 'ENTRADA' | 'SORTIDA'; moment: string }[]).map((x) => [x.avis_id, { tipus: x.tipus, hora: horaMadrid(x.moment) }])))
      if (al.curs_id) {
        const [pe, fe, ex] = await Promise.all([
          supabase.from('periodes').select(COLS_PERIODE).eq('curs_id', al.curs_id),
          supabase.from('festius').select(COLS_FESTIU).eq('curs_id', al.curs_id),
          supabase.from('excepcions').select(COLS_EXCEPCIO).eq('curs_id', al.curs_id),
        ])
        setTotalSessions(pe.error || fe.error || ex.error ? null : contaSessions(pe.data as Periode[], fe.data as Festiu[], ex.data as Excepcio[], al.data_inici))
      } else {
        setTotalSessions(null)
      }
      setPotDesvincular(Boolean((c.data as { formador_pot_desvincular: boolean } | null)?.formador_pot_desvincular))
      setAvisos((v.data ?? []) as Avis[])
      setDisps((d.data ?? []) as Disp[])
      setEvents((e.data ?? []) as Event[])
      setResum(r.totals)
      setError('')
    } catch (x) {
      setError(missatge(x, ca.comu.errorGeneric))
    }
  }, [id, pPreset, pDes, pFins, pInvertit])

  const carregaDies = useCallback(async () => {
    try {
      const r = await rpcFormador<{ dies: Dia[] }>('f_resum_alumne', { p_alumne: id, p_des: des, p_fins: fins })
      setDies(r.dies)
      setErrDies('')
    } catch (x) {
      setErrDies(missatge(x, ca.comu.errorGeneric))
    }
  }, [id, des, fins])

  // Les marques del dia es llegeixen directament: també hi són les d'abans de la data d'inici
  const carregaMarques = useCallback(async (dia: string) => {
    const { data, error: e } = await supabase.from('fitxatges').select('id,tipus,moment,origen,equip,dispositiu_id')
      .eq('alumne_id', id).eq('dia', dia).eq('anulat', false).order('moment').order('id')
    if (e) { setErrCorr(missatge(e, ca.comu.errorGeneric)); setMarquesDia([]); return }
    setMarquesDia((data ?? []).map((m) => ({ id: m.id as number, tipus: m.tipus as 'ENTRADA' | 'SORTIDA', hora: horaMadrid(m.moment as string), origen: m.origen as string, equip: (m.equip as string | null) ?? disps.find((d) => d.id === (m.dispositiu_id as string | null))?.info ?? null })))
  }, [id, disps])

  useEffect(() => { void carregaBase() }, [carregaBase])
  useEffect(() => { if (diaCorr) { setMarquesDia(null); void carregaMarques(diaCorr) } }, [diaCorr, carregaMarques])
  useEffect(() => { if (pestanya === 'calendari') void carregaDies() }, [pestanya, carregaDies])

  const refresca = async () => {
    await Promise.all([carregaBase(), pestanya === 'calendari' || diaCorr ? carregaDies() : Promise.resolve()])
  }

  // L'alumne ja no existeix (eliminat): el menú recordava aquesta fitxa; es torna a la llista
  if (noExisteix) return <Navigate to="/formador/alumnes" replace />
  if (error && !alumne) return <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carregaBase()} />
  if (!alumne) return <Spinner etiqueta={ca.comu.carregant} />

  const curs = cursos.find((c) => c.id === alumne.curs_id)
  const pot = esAdmin || potDesvincular

  const obreDia = (dia: string, avis?: Avis) => {
    // El dia pot ser d'un altre mes (p. ex. un avís antic): cal carregar-lo perquè es vegin les marques reals
    const [y, m] = dia.split('-').map(Number)
    const offDia = (y - avuiMes.getFullYear()) * 12 + (m - 1 - avuiMes.getMonth())
    if (offDia !== off) { setDies(null); setOff(offDia) }
    setDiaCorr(dia)
    setErrCorr('')
    if (avis) {
      setAccio({ tipus: 'nou' })
      setFTipus(avis.marca_indicada ?? 'ENTRADA')
      setFHora(hhmm(avis.hora_indicada))
      setFMotiu(t.motiuAvis)
      setFAvis(avis.id)
    } else {
      setAccio(null)
      setFAvis(null)
    }
  }
  const canviaDiaMarca = (d: string) => {
    if (!d) return
    setDiaCorr(d)
    setErrCorr('')
  }
  const obreNova = () => {
    obreDia(avuiIso())
    iniciaAccio({ tipus: 'nou' })
  }
  const tancaDia = () => { setDiaCorr(null); setAccio(null); setFAvis(null); setErrCorr('') }

  const iniciaAccio = (a: Accio, m?: Marca) => {
    setAccio(a)
    setErrCorr('')
    setFMotiu('')
    setFAvis(null)
    if (a.tipus === 'edita' && m) { setFTipus(m.tipus); setFHora(m.hora) }
    if (a.tipus === 'nou') {
      const ultima = marquesDia?.[marquesDia.length - 1]
      setFTipus(ultima?.tipus === 'ENTRADA' ? 'SORTIDA' : 'ENTRADA')
      setFHora('')
    }
  }

  const desaCorreccio = async () => {
    if (!accio || !diaCorr) return
    if (accio.tipus === 'nou' && diaCorr > avuiIso()) return setErrCorr(t.diaFutur)
    if (fMotiu.trim().length < 3) return setErrCorr(t.motiuObligatori)
    if (accio.tipus !== 'anula' && !/^\d{2}:\d{2}$/.test(fHora)) return setErrCorr(t.horaObligatoria)
    setDesant(true)
    setErrCorr('')
    try {
      if (accio.tipus === 'nou') {
        await rpcFormador('f_fitxatge_crear', { p_alumne: id, p_tipus: fTipus, p_moment: momentMadrid(diaCorr, fHora), p_motiu: fMotiu.trim(), p_avis: fAvis })
      } else if (accio.tipus === 'edita') {
        await rpcFormador('f_fitxatge_editar', { p_id: accio.id, p_moment: momentMadrid(diaCorr, fHora), p_tipus: fTipus, p_motiu: fMotiu.trim() })
      } else {
        await rpcFormador('f_fitxatge_anular', { p_id: accio.id, p_motiu: fMotiu.trim() })
      }
      avisa('ok', t.corregit)
      setAccio(null)
      setFAvis(null)
      await refresca()
      if (diaCorr) await carregaMarques(diaCorr)
    } catch (x) {
      setErrCorr(missatge(x, ca.comu.errorGeneric))
    } finally {
      setDesant(false)
    }
  }

  const desaNota = async () => {
    if (!revisa) return
    setDesant(true)
    setErrAcc('')
    try {
      await rpcFormador('f_avis_revisar', { p_id: revisa.id, p_nota: nota.trim() || null })
      avisa('ok', t.avisRevisat)
      setRevisa(null)
      await carregaBase()
    } catch (x) {
      setErrAcc(missatge(x, ca.comu.errorGeneric))
    } finally {
      setDesant(false)
    }
  }

  const desvincula1 = async () => {
    if (!desvincula) return
    setDesant(true)
    setErrAcc('')
    try {
      await rpcFormador('f_dispositiu_desvincular', { p_id: desvincula.id, p_motiu: motiuDesv.trim() || null })
      avisa('ok', t.desvinculat)
      setDesvincula(null)
      await carregaBase()
    } catch (x) {
      setErrAcc(missatge(x, ca.comu.errorGeneric))
    } finally {
      setDesant(false)
    }
  }

  const nous = avisos.filter((a) => a.estat === 'nou').length

  return (
    <div className="grid gap-4">
      <Link to="/formador/alumnes" className="text-[15px] font-semibold text-enllac underline"><Icona nom="enrere" className="inline h-4 w-4 align-[-3px]" /> {t.enrere}</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{alumne.nom}</h1>
        <span className="hora text-text2">#{alumne.num}</span>
        {alumne.estat === 'baixa' ? <Badge to="ne">{t.baixa}{alumne.sense_acces ? ` · ${t.senseAcces}` : ''}</Badge> : <Badge to="ok">{t.actiu}</Badge>}
      </div>
      <AccionsAlumne a={alumne} onCanvi={() => void refresca()} onEliminat={() => navega('/formador/alumnes', { replace: true })} />
      <p className="text-text2">
        {curs ? `${t.curs}: ${curs.nom}` : t.senseCurs}
        {alumne.data_inici ? ` · ${t.inici}: ${dataCurta(alumne.data_inici)}` : ''}
        {alumne.data_baixa ? ` · ${t.dataBaixa}: ${dataCurta(alumne.data_baixa)}` : ''}
      </p>

      <Tabs
        pestanyes={[
          { id: 'resum', etiqueta: t.pResum },
          { id: 'calendari', etiqueta: t.pCalendari },
          { id: 'avisos', etiqueta: nous ? `${t.pAvisos} (${nous})` : t.pAvisos },
          { id: 'dispositius', etiqueta: t.pDispositius },
        ]}
        actiu={pestanya}
        onCanvi={setPestanya}
      />

      {pestanya === 'resum' && (
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select etiqueta={ca.informes.periode} value={pPreset} onChange={(e) => { setResum(null); setPPreset(e.target.value as Preset) }}>
            <option value="curs">{ca.informes.pCurs}</option>
            <option value="mes">{ca.informes.pMes}</option>
            <option value="mesAnt">{ca.informes.pMesAnt}</option>
            <option value="mida">{ca.informes.pAMida}</option>
          </Select>
          {pPreset === 'mida' ? (
            <>
              <CampData etiqueta={ca.informes.des} valor={pDes} onCanvi={(v) => { setResum(null); setPDes(v) }} />
              <CampData etiqueta={ca.informes.fins} valor={pFins} onCanvi={(v) => { setResum(null); setPFins(v) }} error={pInvertit ? ca.informes.datesInvertides : undefined} />
            </>
          ) : null}
        </div>
      )}

      {pestanya === 'resum' && (resum ? (
        <>
        <Card className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat
            etiqueta={t.assistFetes}
            valor={resum.dies_lectius > 0 ? `${resum.pct_assistencia}%` : '—'}
            nota={resum.dies_lectius > 0 ? t.deSessions(resum.dies_assistits, resum.dies_lectius) : t.capSessioFeta}
          />
          {pPreset === 'curs' ? (
            <>
          <Stat
            etiqueta={t.progres}
            valor={totalSessions ? `${resum.dies_lectius} / ${totalSessions}` : '—'}
            nota={totalSessions ? t.delCurs(Math.round((100 * resum.dies_lectius) / totalSessions)) : t.senseCalendari}
          />
          <Stat
            etiqueta={t.assistTotal}
            valor={totalSessions ? `${Math.round((100 * resum.dies_assistits) / totalSessions)}%` : '—'}
            nota={totalSessions ? t.deSessions(resum.dies_assistits, totalSessions) : undefined}
          />
            </>
          ) : null}
          <Stat etiqueta={ca.alumne.faltes} valor={resum.faltes} nota={`${t.avisades}: ${resum.faltes_avisades} · ${t.senseAvis}: ${resum.faltes_sense_avis}`} />
          <Stat etiqueta={ca.alumne.horesFetes} valor={durada(resum.minuts_ordinaris)} nota={`${ca.alumne.horesEsperades}: ${durada(resum.minuts_esperats)}`} />
          <Stat etiqueta={ca.alumne.saldo} valor={<span className={resum.saldo_minuts < 0 ? 'text-er-fg' : resum.saldo_minuts > 0 ? 'text-ok-fg' : ''}>{saldo(resum.saldo_minuts)}</span>} />
          <div className="col-span-2 rounded-xl border border-in-vora bg-in-bg p-3 text-in-fg">
            <p className="text-[13px] font-semibold">{ca.alumne.ampliades} · {ca.alumne.ampliadesNota}</p>
            <p className="hora text-xl">{durada(resum.minuts_ampliats)}</p>
          </div>
          {resum.dies_sense_sortida > 0 ? <div className="col-span-2 md:col-span-4"><Badge to="pe">{ca.alumne.senseSortidaAvis(resum.dies_sense_sortida)}</Badge></div> : null}
        </Card>
        <FitxaGuia resum={resum} />
        </>
      ) : <Spinner />)}

      {pestanya === 'calendari' && (
        <div className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <Button variant="secundari" aria-label={ca.alumne.mesAnterior} onClick={() => { setDies(null); setOff(off - 1) }}><Icona nom="esquerra" /></Button>
            <h2 className="font-bold first-letter:uppercase">{titolMes}</h2>
            <Button variant="secundari" aria-label={ca.alumne.mesSeguent} disabled={off >= 0} onClick={() => { setDies(null); setOff(off + 1) }}><Icona nom="dreta" /></Button>
          </div>
          <div><Button onClick={obreNova}>{t.afegeixMarca}</Button></div>
          {errDies ? <ErrorState titol={errDies} onReintenta={() => void carregaDies()} /> : null}
          {!errDies && !dies ? <Spinner /> : null}
          {dies && dies.length === 0 ? <Empty titol={ca.alumne.capDia} /> : null}
          {dies?.map((d) => {
            const e = estatDia(d)
            return (
              <Card key={d.dia} className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold first-letter:uppercase">{formataData(d.dia)}</p>
                  <div className="flex items-center gap-2">
                    <Badge to={e.to}>{e.text}</Badge>
                    <Button variant="secundari" onClick={() => obreDia(d.dia)}>{t.corregeix}</Button>
                  </div>
                </div>
                {d.marques.length > 0 ? (
                  <ul className="flex flex-wrap gap-x-4 gap-y-1">
                    {d.marques.map((mk) => (
                      <li key={mk.id} className="text-[15px]">
                        <span className="text-text2">{mk.tipus === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida}</span>{' '}
                        <span className="hora">{mk.hora}</span>{' '}
                        <span className="text-[13px] text-text2">({t.origens[mk.origen] ?? mk.origen}{mk.equip ? ` · ${mk.equip}` : ''})</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {avisos.filter((a) => a.data === d.dia).map((a) => (
                  <div key={a.id} className="rounded-xl border border-vora bg-elevat p-2 text-[14px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{t.avisDelDia}: {ca.alumne.categories[a.categoria] ?? a.categoria}</span>
                      <Badge to={a.estat === 'nou' ? 'pe' : 'ok'}>{a.estat === 'nou' ? t.nou : t.revisat}</Badge>
                      {marcaDeAvis[a.id]
                        ? <Badge to="in">{t.marcaCreadaBadge}: {t.marcaCreadaDetall(marcaDeAvis[a.id].tipus === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida, marcaDeAvis[a.id].hora)}</Badge>
                        : a.marca_indicada ? <Badge to="ne">{t.senseMarcaBadge}</Badge> : null}
                    </div>
                    {a.marca_indicada ? <p className="text-text2">{a.marca_indicada === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida}{a.hora_indicada ? <> · <span className="hora">{hhmm(a.hora_indicada)}</span></> : null}</p> : null}
                    {a.comentari ? <p className="text-text2">{a.comentari}</p> : null}
                    {a.nota_formador ? <p><span className="font-semibold">{t.nota}:</span> {a.nota_formador}</p> : null}
                  </div>
                ))}
                {d.lectiu && d.tancat && (d.minuts_ordinaris > 0 || d.minuts_ampliats > 0) ? (
                  <p className="text-[13px] text-text2">
                    {ca.alumne.ordinaries}: <span className="hora">{durada(d.minuts_ordinaris)}</span>
                    {d.minuts_ampliats > 0 ? <> · {ca.alumne.ampliades}: <span className="hora">{durada(d.minuts_ampliats)}</span></> : null}
                    {d.saldo_minuts !== null ? <> · {ca.alumne.saldo}: <span className="hora">{saldo(d.saldo_minuts)}</span></> : null}
                  </p>
                ) : null}
              </Card>
            )
          })}
        </div>
      )}

      {pestanya === 'avisos' && (avisos.length === 0 ? <Empty titol={t.capAvis} /> : (
        <div className="grid gap-3">
          {avisos.map((a) => (
            <Card key={a.id} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold">{ca.alumne.categories[a.categoria] ?? a.categoria} · <span className="first-letter:uppercase">{formataData(a.data)}</span></p>
                <span className="inline-flex flex-wrap items-center gap-1">
                  <Badge to={a.estat === 'nou' ? 'pe' : 'ok'}>{a.estat === 'nou' ? t.nou : t.revisat}</Badge>
                  {marcaDeAvis[a.id] ? <Badge to="in">{t.marcaCreadaBadge}: {t.marcaCreadaDetall(marcaDeAvis[a.id].tipus === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida, marcaDeAvis[a.id].hora)}</Badge> : null}
                </span>
              </div>
              {a.marca_indicada ? <p className="text-[15px]">{a.marca_indicada === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida}{a.hora_indicada ? <> · <span className="hora">{hhmm(a.hora_indicada)}</span></> : null}</p> : null}
              {a.comentari ? <p className="text-text2">{a.comentari}</p> : null}
              {a.nota_formador ? <p className="rounded-xl border border-vora bg-elevat p-2 text-[15px]"><span className="font-semibold">{t.nota}:</span> {a.nota_formador}</p> : null}
              <div className="flex flex-wrap gap-2">
                {a.marca_indicada && a.hora_indicada && !marcaDeAvis[a.id] ? <Button variant="secundari" onClick={() => { setPestanya('calendari'); obreDia(a.data, a) }}>{t.creaMarca}</Button> : null}
                <Button variant={a.estat === 'nou' ? 'primari' : 'secundari'} onClick={() => { setRevisa(a); setNota(a.nota_formador ?? ''); setErrAcc('') }}>{a.estat === 'nou' ? t.revisa : t.editaNota}</Button>
              </div>
            </Card>
          ))}
        </div>
      ))}

      {pestanya === 'dispositius' && (
        <div className="grid gap-4">
          {disps.length === 0 ? <Empty titol={t.capDisp} /> : disps.map((d) => (
            <Card key={d.id} className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid gap-1">
                <p className="font-semibold">{d.info || t.dispSenseInfo}</p>
                <p className="text-[13px] text-text2">{t.vinculat}: {dataHora(d.vinculat_el)} · {t.ultimUs}: {dataHora(d.ultim_us)}</p>
                {d.estat === 'desvinculat' ? <p className="text-[13px] text-text2">{t.desvinculatEl}: {d.desvinculat_el ? dataHora(d.desvinculat_el) : '—'}{d.desvinculat_motiu ? ` · ${d.desvinculat_motiu}` : ''}</p> : null}
              </div>
              <div className="flex items-center gap-2">
                <Badge to={d.estat === 'actiu' ? 'ok' : 'ne'}>{d.estat === 'actiu' ? t.dispActiu : t.dispDesvinculat}</Badge>
                {d.estat === 'actiu' && pot ? <Button variant="perill" onClick={() => { setDesvincula(d); setMotiuDesv(''); setErrAcc('') }}>{t.desvincula}</Button> : null}
              </div>
            </Card>
          ))}
          {disps.some((d) => d.estat === 'actiu') && !pot ? <p className="text-[13px] text-text2">{t.nomesAdmin}</p> : null}
          <h2 className="text-lg font-bold">{t.historialDisp}</h2>
          {events.length === 0 ? <Empty titol={t.capEvent} /> : (
            <DataTable imprimible={{ titol: ca.impressio.titols.fitxaDispositius }}
              files={events}
              id={(e) => String(e.id)}
              columnes={[
                { clau: 'quan', titol: t.colQuan, valor: (e) => dataHora(e.quan), ordre: (e) => e.quan, cel: (e) => <span className="hora">{dataHora(e.quan)}</span> },
                { clau: 'event', titol: t.colEvent, valor: (e) => t.events[e.event] ?? e.event, cel: (e) => t.events[e.event] ?? e.event },
                { clau: 'detall', titol: t.colDetall, valor: (e) => e.detall, cel: (e) => e.detall ?? '—' },
              ]}
            />
          )}
        </div>
      )}

      {/* Correcció de marques d'un dia */}
      <Modal obert={diaCorr !== null} titol={diaCorr ? `${t.corregeix} · ${formataData(diaCorr)}` : t.corregeix} onTanca={tancaDia}>
        <div className="grid gap-4">
          {diaCorr && alumne.data_inici && diaCorr < alumne.data_inici ? <p className="rounded-xl border border-av-vora bg-av-bg p-2 text-[14px] text-av-fg">{t.diaAbansInici(dataCurta(alumne.data_inici))}</p> : null}
          {marquesDia === null ? <Spinner /> : null}
          {marquesDia?.length === 0 ? <p className="text-text2">{t.capMarca}</p> : null}
          {marquesDia?.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-vora p-2">
              <p><span className="text-text2">{m.tipus === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida}</span> <span className="hora">{m.hora}</span> <span className="text-[13px] text-text2">({t.origens[m.origen] ?? m.origen}{m.equip ? ` · ${m.equip}` : ''})</span></p>
              <div className="flex gap-2">
                <Button variant="secundari" onClick={() => iniciaAccio({ tipus: 'edita', id: m.id }, m)}>{t.edita}</Button>
                <Button variant="perill" onClick={() => iniciaAccio({ tipus: 'anula', id: m.id }, m)}>{t.anula}</Button>
              </div>
            </div>
          ))}
          {!accio ? <Button disabled={marquesDia === null} onClick={() => iniciaAccio({ tipus: 'nou' })}>{t.afegeix}</Button> : (
            <div className="grid gap-3 rounded-xl border border-vora bg-elevat p-3">
              <p className="font-bold">{accio.tipus === 'nou' ? t.afegeix : accio.tipus === 'edita' ? t.edita : t.anula}</p>
              {accio.tipus === 'nou' && diaCorr ? <CampData etiqueta={t.diaMarca} ajuda={t.diaMarcaAjuda} valor={diaCorr} onCanvi={canviaDiaMarca} anyMax={new Date().getFullYear()} /> : null}
              {accio.tipus !== 'anula' ? (
                <div className="grid grid-cols-2 gap-3">
                  <Select etiqueta={t.tipusMarca} value={fTipus} onChange={(e) => setFTipus(e.target.value as 'ENTRADA' | 'SORTIDA')}>
                    <option value="ENTRADA">{ca.alumne.entrada}</option>
                    <option value="SORTIDA">{ca.alumne.sortida}</option>
                  </Select>
                  <Field etiqueta={t.hora} type="time" value={fHora} onChange={(e) => setFHora(e.target.value)} />
                </div>
              ) : null}
              <MotiuCamp key={`${accio.tipus}-${accio.id ?? 'n'}-${fAvis ?? ''}`} etiqueta={t.motiu} ajuda={t.motiuAjuda} opcions={ca.motius[accio.tipus === 'nou' ? 'crea' : accio.tipus === 'edita' ? 'edita' : 'anula']} valor={fMotiu} onCanvi={setFMotiu} />
              {errCorr ? <p role="alert" className="text-[13px] font-semibold text-er-fg">{errCorr}</p> : null}
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secundari" onClick={() => { setAccio(null); setErrCorr('') }}>{ca.comu.cancela}</Button>
                <Button variant={accio.tipus === 'anula' ? 'perill' : 'primari'} carregant={desant} onClick={() => void desaCorreccio()}>{accio.tipus === 'anula' ? t.anula : ca.comu.desa}</Button>
              </div>
            </div>
          )}
          {!accio && errCorr ? <p role="alert" className="text-[13px] font-semibold text-er-fg">{errCorr}</p> : null}
        </div>
      </Modal>

      {/* Revisió d'un avís */}
      <Modal obert={revisa !== null} titol={t.revisa} onTanca={() => setRevisa(null)}>
        <div className="grid gap-3">
          <div>
            <label htmlFor="nota-avis" className="mb-1 block text-[15px] font-semibold">{t.nota}</label>
            <textarea id="nota-avis" rows={3} value={nota} maxLength={NOTA_MAX} onChange={(e) => setNota(e.target.value)} className="w-full rounded-xl border border-vora bg-fons p-3 text-[16px] text-text" />
            <div className="mt-1 flex flex-wrap justify-between gap-2 text-[13px] text-text2">
              <span>{ca.avisosPantalla.notaAjuda} <span className="font-semibold">{ca.avisosPantalla.notaSalut}</span></span>
              <span className="hora">{nota.length}/{NOTA_MAX}</span>
            </div>
          </div>
          {errAcc ? <p role="alert" className="text-[13px] font-semibold text-er-fg">{errAcc}</p> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secundari" onClick={() => setRevisa(null)}>{ca.comu.cancela}</Button>
            <Button carregant={desant} onClick={() => void desaNota()}>{t.marcaRevisat}</Button>
          </div>
        </div>
      </Modal>

      {/* Desvincular un dispositiu */}
      <Modal obert={desvincula !== null} titol={t.desvincula} onTanca={() => setDesvincula(null)}>
        <div className="grid gap-3">
          <p className="text-text2">{t.desvinculaText}</p>
          <MotiuCamp etiqueta={t.motiuOpcional} opcions={ca.motius.desvincula} valor={motiuDesv} onCanvi={setMotiuDesv} />
          {errAcc ? <p role="alert" className="text-[13px] font-semibold text-er-fg">{errAcc}</p> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secundari" onClick={() => setDesvincula(null)}>{ca.comu.cancela}</Button>
            <Button variant="perill" carregant={desant} onClick={() => void desvincula1()}>{t.desvincula}</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

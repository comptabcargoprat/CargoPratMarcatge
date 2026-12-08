import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { avuiIso, hhmm, momentMadrid } from '../lib/dates'
import { data as formataData } from '../lib/format'
import { supabase } from '../lib/supabase'
import { Badge, Button, CampData, CampHora, DataTable, Empty, ErrorState, Modal, Select, Spinner, useToast } from '../ui'
import { missatge } from './calTipus'
import { useCursos } from './Cursos'
import { useEstat } from './estat'
import { TOTS, useFiltreCurs } from './filtreCurs'
import { FranjaCurs } from './FranjaCurs'
import { MotiuCamp } from './MotiuCamp'
import { useNotaMax } from './notaMax'

type Avis = {
  id: string; alumne_id: string; data: string; categoria: string; comentari: string | null
  marca_indicada: 'ENTRADA' | 'SORTIDA' | null; hora_indicada: string | null
  estat: 'nou' | 'revisat'; nota_formador: string | null; creat_el: string
}
type MarcaAvis = { tipus: 'ENTRADA' | 'SORTIDA'; hora: string }
type Alu = { id: string; num: number; nom: string; curs_id: string | null }

const LIMIT = 300
const t = ca.avisosPantalla
const hhmmMadrid = (iso: string) =>
  new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))
const dataHora = (iso: string) =>
  new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso))

/** F5 · Safata d'avisos: filtre per estat, curs i dates; revisió amb nota visible a l'alumne i creació de la marca indicada. */
export default function Avisos() {
  const { cursos } = useCursos()
  const avisa = useToast()
  const notaMax = useNotaMax()
  const [estat, setEstat] = useEstat<string>('avisos.estat', 'nou')
  const { filtre: curs, setFiltre: setCurs, nom: nomFiltre } = useFiltreCurs('avisos')
  const [des, setDes] = useEstat<string>('avisos.des', '')
  const [fins, setFins] = useEstat<string>('avisos.fins', '')
  const [filtreAlumne, setFiltreAlumne] = useEstat<string>('avisos.alumne', TOTS)
  const [params, setParams] = useSearchParams()
  const [marcaDeAvis, setMarcaDeAvis] = useState<Record<string, MarcaAvis>>({})

  const [alumnes, setAlumnes] = useState<Alu[] | null>(null)
  const [avisos, setAvisos] = useState<Avis[] | null>(null)
  const [nousTotal, setNousTotal] = useState<number | null>(null)
  const [error, setError] = useState('')

  const [obert, setObert] = useState<Avis | null>(null)
  const [nota, setNota] = useState('')
  const [errAcc, setErrAcc] = useState('')
  const [desant, setDesant] = useState(false)

  const [marcaDe, setMarcaDe] = useState<Avis | null>(null)
  const [mTipus, setMTipus] = useState<'ENTRADA' | 'SORTIDA'>('ENTRADA')
  const [mHora, setMHora] = useState('')
  const [mMotiu, setMMotiu] = useState('')
  const [mDia, setMDia] = useState('')
  const [errMarca, setErrMarca] = useState('')

  const nomCurs = useMemo(() => Object.fromEntries(cursos.map((c) => [c.id, c.nom])), [cursos])
  const alu = useMemo(() => Object.fromEntries((alumnes ?? []).map((a) => [a.id, a])), [alumnes])
  const datesInvertides = des !== '' && fins !== '' && des > fins

  useEffect(() => {
    const al = params.get('alumne')
    if (!al) return
    const d = params.get('data') ?? ''
    setEstat('tots')
    setCurs(TOTS)
    setFiltreAlumne(al)
    setDes(d)
    setFins(d)
    setParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let viu = true
    void supabase
      .from('alumnes')
      .select('id,num,nom,curs_id')
      .then(({ data, error: e }) => {
        if (!viu) return
        if (e) setError(e.message)
        else setAlumnes(data as Alu[])
      })
    return () => {
      viu = false
    }
  }, [])

  const carrega = useCallback(async () => {
    if (!alumnes || datesInvertides) return
    try {
      let q = supabase
        .from('avisos')
        .select('id,alumne_id,data,categoria,comentari,marca_indicada,hora_indicada,estat,nota_formador,creat_el')
        .order('data', { ascending: false })
        .order('creat_el', { ascending: false })
        .limit(LIMIT)
      if (estat !== 'tots') q = q.eq('estat', estat)
      if (des) q = q.gte('data', des)
      if (fins) q = q.lte('data', fins)
      if (filtreAlumne !== TOTS) q = q.eq('alumne_id', filtreAlumne)
      if (curs !== TOTS) {
        const ids = alumnes.filter((a) => a.curs_id === curs).map((a) => a.id)
        if (ids.length === 0) {
          setAvisos([])
          setError('')
          return
        }
        q = q.in('alumne_id', ids)
      }
      const [r, n] = await Promise.all([q, supabase.from('avisos').select('id', { count: 'exact', head: true }).eq('estat', 'nou')])
      if (r.error) throw new Error(r.error.message)
      setAvisos(r.data as Avis[])
      setNousTotal(n.count ?? null)
      // Marques creades a partir d'un avís (és un afegit: si falla, la safata es mostra igualment)
      const ids = (r.data as Avis[]).map((a) => a.id)
      const mk: Record<string, MarcaAvis> = {}
      if (ids.length > 0) {
        const m = await supabase.from('fitxatges').select('avis_id,tipus,moment').in('avis_id', ids).eq('anulat', false)
        if (!m.error) for (const x of m.data as { avis_id: string; tipus: 'ENTRADA' | 'SORTIDA'; moment: string }[]) mk[x.avis_id] = { tipus: x.tipus, hora: hhmmMadrid(x.moment) }
      }
      setMarcaDeAvis(mk)
      setError('')
    } catch (e) {
      setError(missatge(e, ca.comu.errorGeneric))
    }
  }, [alumnes, estat, curs, des, fins, filtreAlumne, datesInvertides])

  useEffect(() => {
    void carrega()
  }, [carrega])

  const obre = (a: Avis) => {
    setObert(a)
    setNota(a.nota_formador ?? '')
    setErrAcc('')
  }

  const desaRevisio = async () => {
    if (!obert) return
    setDesant(true)
    setErrAcc('')
    try {
      await rpcFormador('f_avis_revisar', { p_id: obert.id, p_nota: nota.trim() || null })
      avisa('ok', obert.estat === 'nou' ? t.avisRevisat : t.notaDesada)
      setObert(null)
      await carrega()
    } catch (e) {
      setErrAcc(missatge(e, ca.comu.errorGeneric))
    } finally {
      setDesant(false)
    }
  }

  const obreMarca = (a: Avis) => {
    setObert(null)
    setMarcaDe(a)
    setMTipus(a.marca_indicada ?? 'ENTRADA')
    setMHora(hhmm(a.hora_indicada))
    setMMotiu(t.marcaDefecte)
    setMDia(a.data)
    setErrMarca('')
  }

  const desaMarca = async () => {
    if (!marcaDe) return
    if (!/^\d{2}:\d{2}$/.test(mHora)) return setErrMarca(t.marcaHoraObligatoria)
    if (!mDia) return setErrMarca(t.marcaDiaObligatori)
    if (mDia > avuiIso()) return setErrMarca(t.marcaDiaFutur)
    if (mMotiu.trim().length < 3) return setErrMarca(t.marcaMotiuObligatori)
    setDesant(true)
    setErrMarca('')
    try {
      await rpcFormador('f_fitxatge_crear', { p_alumne: marcaDe.alumne_id, p_tipus: mTipus, p_moment: momentMadrid(mDia, mHora), p_motiu: mMotiu.trim(), p_avis: marcaDe.id })
      avisa('ok', t.marcaCreada)
      const a = marcaDe
      setMarcaDe(null)
      obre(a)
    } catch (e) {
      setErrMarca(missatge(e, ca.comu.errorGeneric))
    } finally {
      setDesant(false)
    }
  }

  const netejaDates = des !== '' || fins !== ''

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.titol}</h1>
        {nousTotal !== null && nousTotal > 0 ? <Badge to="pe">{t.nousN(nousTotal)}</Badge> : null}
      </div>
      <FranjaCurs nom={nomFiltre} camps={[{ etiqueta: ca.formador.guia.resumAvisosNous, valor: <span className="hora">{nousTotal ?? '—'}</span> }]} />
      <p className="text-text2">{t.ajuda}</p>

      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Select etiqueta={t.filtreEstat} value={estat} onChange={(e) => setEstat(e.target.value)}>
          {Object.entries(t.estats).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select etiqueta={t.filtreCurs} value={curs} onChange={(e) => setCurs(e.target.value)}>
          <option value={TOTS}>{ca.alumnes.totsCursos}</option>
          {cursos.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        </Select>
        <Select etiqueta={t.filtreAlumne} value={filtreAlumne} onChange={(e) => setFiltreAlumne(e.target.value)}>
          <option value={TOTS}>{t.totsAlumnes}</option>
          {(alumnes ?? []).filter((a) => curs === TOTS || a.curs_id === curs).sort((a, b) => a.nom.localeCompare(b.nom, 'ca')).map((a) => <option key={a.id} value={a.id}>{a.nom}</option>)}
        </Select>
        <CampData etiqueta={t.des} valor={des} onCanvi={setDes} />
        <CampData etiqueta={t.fins} valor={fins} onCanvi={setFins} error={datesInvertides ? ca.informes.datesInvertides : undefined} />
      </div>
      {netejaDates ? <div><Button variant="fantasma" mida="petit" onClick={() => { setDes(''); setFins('') }}>{t.netejaDates}</Button></div> : null}

      {error && !avisos ? <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} /> : null}
      {!avisos && !error ? <Spinner etiqueta={ca.comu.carregant} /> : null}
      {avisos && avisos.length === 0 ? <Empty titol={t.cap} text={t.capText} /> : null}
      {avisos && avisos.length > 0 ? (
        <>
          <DataTable imprimible={{ titol: ca.impressio.titols.avisos }}
            files={avisos}
            id={(a) => a.id}
            columnes={[
              { clau: 'dia', titol: t.colDia, valor: (a) => formataData(a.data), ordre: (a) => a.data, cel: (a) => <span className="first-letter:uppercase">{formataData(a.data)}</span> },
              { clau: 'alumne', titol: t.colAlumne, valor: (a) => alu[a.alumne_id]?.nom, cel: (a) => <span className="font-semibold">{alu[a.alumne_id]?.nom ?? '—'}</span> },
              { clau: 'curs', titol: t.colCurs, valor: (a) => { const c = alu[a.alumne_id]?.curs_id; return c ? nomCurs[c] ?? '' : ca.alumnes.senseCurs }, cel: (a) => { const c = alu[a.alumne_id]?.curs_id; return c ? nomCurs[c] ?? '—' : <Badge to="ne">{ca.alumnes.senseCurs}</Badge> } },
              { clau: 'categoria', titol: t.colCategoria, valor: (a) => ca.alumne.categories[a.categoria] ?? a.categoria, cel: (a) => <Badge to="in">{ca.alumne.categories[a.categoria] ?? a.categoria}</Badge> },
              {
                clau: 'marca', titol: t.colMarca,
                valor: (a) => (a.marca_indicada ? `${a.marca_indicada === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida}${a.hora_indicada ? ` · ${hhmm(a.hora_indicada)}` : ''}` : ''),
                cel: (a) => a.marca_indicada
                  ? <span>{a.marca_indicada === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida}{a.hora_indicada ? <> · <span className="hora">{hhmm(a.hora_indicada)}</span></> : null}</span>
                  : <span className="text-text2">—</span>,
              },
              { clau: 'comentari', titol: t.colComentari, valor: (a) => a.comentari, cel: (a) => <span className="line-clamp-2 max-w-64 text-text2">{a.comentari || '—'}</span> },
              {
                clau: 'estat', titol: t.colEstat, valor: (a) => (a.estat === 'nou' ? t.nou : t.revisat),
                cel: (a) => (
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <Badge to={a.estat === 'nou' ? 'pe' : 'ok'}>{a.estat === 'nou' ? t.nou : t.revisat}</Badge>
                    {marcaDeAvis[a.id] ? <Badge to="in">{t.marcaCreadaBadge}</Badge> : null}
                  </span>
                ),
              },
              { clau: 'accio', titol: t.colAccio, dreta: true, cel: (a) => <Button mida="petit" variant={a.estat === 'nou' ? 'primari' : 'secundari'} onClick={() => obre(a)}>{t.obre}</Button> },
            ]}
          />
          {avisos.length >= LIMIT ? <p className="text-[13px] text-text2">{t.limit(LIMIT)}</p> : null}
        </>
      ) : null}

      {/* Detall i revisió */}
      <Modal obert={obert !== null} titol={t.detall} onTanca={() => setObert(null)}>
        {obert ? (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">{ca.alumne.categories[obert.categoria] ?? obert.categoria} · <span className="first-letter:uppercase">{formataData(obert.data)}</span></p>
              <Badge to={obert.estat === 'nou' ? 'pe' : 'ok'}>{obert.estat === 'nou' ? t.nou : t.revisat}</Badge>
            </div>
            <p>
              <Link to={`/formador/alumnes/${obert.alumne_id}`} className="font-semibold text-enllac underline">{alu[obert.alumne_id]?.nom ?? '—'}</Link>
              {alu[obert.alumne_id]?.curs_id ? <span className="text-text2"> · {nomCurs[alu[obert.alumne_id].curs_id as string] ?? ''}</span> : null}
            </p>
            <p className="text-[13px] text-text2">{t.enviatEl}: {dataHora(obert.creat_el)}</p>
            <p className="rounded-xl border border-vora bg-elevat p-3">{obert.comentari || <span className="text-text2">{t.sense}</span>}</p>
            <p className="text-[15px]">
              {obert.marca_indicada
                ? <>{obert.marca_indicada === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida}{obert.hora_indicada ? <> · <span className="hora">{hhmm(obert.hora_indicada)}</span></> : null}</>
                : <span className="text-text2">{t.senseMarca}</span>}
            </p>
            {marcaDeAvis[obert.id] ? (
              <p role="status" className="rounded-xl border border-in-vora bg-in-bg p-2 text-[14px] text-in-fg">
                {t.marcaCreadaDetall(marcaDeAvis[obert.id].tipus === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida, marcaDeAvis[obert.id].hora)}
              </p>
            ) : null}
            <div>
              <label htmlFor="nota-avisos" className="mb-1 block text-[15px] font-semibold">{t.nota}</label>
              <textarea id="nota-avisos" rows={3} value={nota} maxLength={notaMax} onChange={(e) => setNota(e.target.value)} className="w-full rounded-xl border border-vora bg-fons p-3 text-[16px] text-text" aria-describedby="nota-avisos-ajuda" />
              <div id="nota-avisos-ajuda" className="mt-1 flex flex-wrap justify-between gap-2 text-[13px] text-text2">
                <span>{t.notaAjuda} <span className="font-semibold">{t.notaSalut}</span></span>
                <span className="hora">{nota.length}/{notaMax}</span>
              </div>
            </div>
            {errAcc ? <p role="alert" className="text-[13px] font-semibold text-er-fg">{errAcc}</p> : null}
            <div className="flex flex-wrap justify-end gap-2">
              {obert.marca_indicada && obert.hora_indicada ? <Button variant="secundari" onClick={() => obreMarca(obert)}>{t.creaMarca}</Button> : null}
              <Button variant="secundari" onClick={() => setObert(null)}>{ca.comu.cancela}</Button>
              <Button carregant={desant} onClick={() => void desaRevisio()}>{obert.estat === 'nou' ? t.marcaRevisat : t.desaNota}</Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Crear la marca indicada a l'avís */}
      <Modal obert={marcaDe !== null} titol={t.marcaTitol} onTanca={() => setMarcaDe(null)}>
        {marcaDe ? (
          <div className="grid gap-3">
            <p><span className="font-semibold">{alu[marcaDe.alumne_id]?.nom ?? '—'}</span> · <span>{t.marcaAvisDe(formataData(marcaDe.data))}</span></p>
            <CampData etiqueta={t.marcaDia} ajuda={t.marcaDiaAjuda} valor={mDia} onCanvi={setMDia} anyMax={new Date().getFullYear()} />
            <Select etiqueta={t.marcaTipus} value={mTipus} onChange={(e) => setMTipus(e.target.value as 'ENTRADA' | 'SORTIDA')}>
              <option value="ENTRADA">{ca.alumne.entrada}</option>
              <option value="SORTIDA">{ca.alumne.sortida}</option>
            </Select>
            <CampHora etiqueta={t.marcaHora} valor={mHora} onCanvi={setMHora} />
            <MotiuCamp etiqueta={t.marcaMotiu} ajuda={t.marcaMotiuAjuda} opcions={ca.motius.crea} valor={mMotiu} onCanvi={setMMotiu} />
            <p className="text-[13px] text-text2">{t.marcaAjuda} {t.marcaNota}</p>
            {errMarca ? <p role="alert" className="text-[13px] font-semibold text-er-fg">{errMarca}</p> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secundari" onClick={() => { const a = marcaDe; setMarcaDe(null); obre(a) }}>{ca.comu.cancela}</Button>
              <Button carregant={desant} onClick={() => void desaMarca()}>{ca.comu.desa}</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

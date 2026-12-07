import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { hhmm, momentMadrid } from '../lib/dates'
import { data as formataData } from '../lib/format'
import { supabase } from '../lib/supabase'
import { Badge, Button, DataTable, Empty, ErrorState, Field, Modal, Select, Spinner, useToast } from '../ui'
import { missatge } from './calTipus'
import { useCursos } from './Cursos'
import { MotiuCamp } from './MotiuCamp'
import { TOTS, useFiltreCurs } from './filtreCurs'
import { FranjaCurs } from './FranjaCurs'

type Fila = { alumne_id: string; nom: string; curs_id: string | null; dia: string; hora_entrada: string; fitxatge_id: number }
type AvisRes = { id: string; alumne_id: string; data: string; categoria: string; marca_indicada: 'ENTRADA' | 'SORTIDA' | null; hora_indicada: string | null }

const t = ca.senseSortida

/** F4 · Entrades de dies passats sense sortida, amb l'avís de l'alumne (si n'hi ha) i l'acció ràpida «Afegeix la sortida». */
export default function SenseSortida() {
  const { cursos, carregat } = useCursos()
  const avisa = useToast()
  const { filtre, setFiltre, nom: nomFiltre } = useFiltreCurs('sensesortida')
  const [files, setFiles] = useState<Fila[] | null>(null)
  const [params, setParams] = useSearchParams()
  const alumneF = params.get('alumne')
  const [avisos, setAvisos] = useState<AvisRes[]>([])
  const [error, setError] = useState('')

  const [fila, setFila] = useState<Fila | null>(null)
  const [hora, setHora] = useState('')
  const [motiu, setMotiu] = useState('')
  const [avisId, setAvisId] = useState<string | null>(null)
  const [errForm, setErrForm] = useState('')
  const [desant, setDesant] = useState(false)

  const nomCurs = useMemo(() => Object.fromEntries(cursos.map((c) => [c.id, c.nom])), [cursos])

  const carrega = useCallback(async () => {
    try {
      const f = await rpcFormador<Fila[]>('f_sense_sortida', { p_curs: filtre === TOTS ? null : filtre })
      let av: AvisRes[] = []
      if (f.length > 0) {
        // L'avís és un afegit: si no es pot llegir, la llista es mostra igualment
        const r = await supabase.from('avisos').select('id,alumne_id,data,categoria,marca_indicada,hora_indicada')
          .in('alumne_id', [...new Set(f.map((x) => x.alumne_id))]).in('data', [...new Set(f.map((x) => x.dia))])
        if (!r.error) av = r.data as AvisRes[]
      }
      setFiles(f)
      setAvisos(av)
      setError('')
    } catch (e) {
      setError(missatge(e, ca.comu.errorGeneric))
    }
  }, [filtre])

  useEffect(() => {
    if (carregat) void carrega()
  }, [carregat, carrega])

  // Si l'alumne ha avisat d'aquest dia, es prefereix l'avís que indica una sortida
  const avisDe = (f: Fila) => {
    const llista = avisos.filter((a) => a.alumne_id === f.alumne_id && a.data === f.dia)
    return llista.find((a) => a.marca_indicada === 'SORTIDA') ?? llista[0]
  }

  const obre = (f: Fila) => {
    const a = avisDe(f)
    const fiCurs = cursos.find((c) => c.id === f.curs_id)?.hora_fi
    setFila(f)
    setAvisId(a?.id ?? null)
    setHora(a?.marca_indicada === 'SORTIDA' && a.hora_indicada ? hhmm(a.hora_indicada) : fiCurs ? hhmm(fiCurs) : '')
    setMotiu(a ? ca.fitxa.motiuAvis : t.motiuDefecte)
    setErrForm('')
  }

  const desa = async () => {
    if (!fila) return
    if (!/^\d{2}:\d{2}$/.test(hora)) return setErrForm(ca.fitxa.horaObligatoria)
    if (hora <= fila.hora_entrada) return setErrForm(t.horaPosterior(fila.hora_entrada))
    if (motiu.trim().length < 3) return setErrForm(ca.fitxa.motiuObligatori)
    setDesant(true)
    setErrForm('')
    try {
      await rpcFormador('f_fitxatge_crear', { p_alumne: fila.alumne_id, p_tipus: 'SORTIDA', p_moment: momentMadrid(fila.dia, hora), p_motiu: motiu.trim(), p_avis: avisId })
      avisa('ok', t.afegida)
      setFila(null)
      await carrega()
    } catch (e) {
      setErrForm(missatge(e, ca.comu.errorGeneric))
    } finally {
      setDesant(false)
    }
  }

  const llista = (files ?? []).filter((f) => !alumneF || f.alumne_id === alumneF)

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.titol}</h1>
        <Select etiqueta={ca.alumnes.filtreCurs} value={filtre} onChange={(e) => setFiltre(e.target.value)} className="w-full sm:w-72">
          <option value={TOTS}>{ca.alumnes.totsCursos}</option>
          {cursos.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        </Select>
      </div>
      <FranjaCurs nom={nomFiltre} camps={[{ etiqueta: ca.formador.guia.resumPendents, valor: <span className="hora">{files ? llista.length : '—'}</span> }]} />
      <p className="text-text2">{t.ajuda}</p>

      {alumneF ? (
        <div className="flex flex-wrap items-center gap-2">
          <Badge to="in">{t.nomesAlumne(files?.find((f) => f.alumne_id === alumneF)?.nom ?? '…')}</Badge>
          <Button variant="fantasma" mida="petit" onClick={() => setParams({})}>{t.mostraTots}</Button>
        </div>
      ) : null}

      {error && !files ? <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} /> : null}
      {!files && !error ? <Spinner etiqueta={ca.comu.carregant} /> : null}
      {files && llista.length === 0 ? <Empty titol={t.cap} text={t.capText} /> : null}
      {files && llista.length > 0 ? (
        <DataTable
          files={llista}
          id={(f) => String(f.fitxatge_id)}
          columnes={[
            { clau: 'nom', titol: t.colAlumne, valor: (f) => f.nom, cel: (f) => <Link to={`/formador/alumnes/${f.alumne_id}`} className="font-semibold text-enllac underline">{f.nom}</Link> },
            { clau: 'curs', titol: t.colCurs, valor: (f) => (f.curs_id ? nomCurs[f.curs_id] ?? '' : ca.alumnes.senseCurs), cel: (f) => (f.curs_id ? nomCurs[f.curs_id] ?? '—' : <Badge to="ne">{ca.alumnes.senseCurs}</Badge>) },
            { clau: 'dia', titol: t.colDia, valor: (f) => formataData(f.dia), ordre: (f) => f.dia, cel: (f) => <span className="first-letter:uppercase">{formataData(f.dia)}</span> },
            { clau: 'entrada', titol: t.colEntrada, valor: (f) => f.hora_entrada, cel: (f) => <span className="hora">{f.hora_entrada}</span> },
            {
              clau: 'avis', titol: t.colAvis,
              valor: (f) => { const a = avisDe(f); return a ? `${ca.alumne.categories[a.categoria] ?? a.categoria}${a.marca_indicada === 'SORTIDA' && a.hora_indicada ? ` · ${hhmm(a.hora_indicada)}` : ''}` : '' },
              cel: (f) => {
                const a = avisDe(f)
                if (!a) return <span className="text-text2">—</span>
                return (
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <Badge to="pe">{ca.alumne.categories[a.categoria] ?? a.categoria}</Badge>
                    {a.marca_indicada === 'SORTIDA' && a.hora_indicada ? <span className="hora text-[13px]">{hhmm(a.hora_indicada)}</span> : null}
                  </span>
                )
              },
            },
            { clau: 'accio', titol: t.colAccio, dreta: true, cel: (f) => <Button mida="petit" onClick={() => obre(f)}>{t.afegeix}</Button> },
          ]}
        />
      ) : null}

      <Modal obert={fila !== null} titol={t.afegeix} onTanca={() => setFila(null)}>
        {fila ? (
          <div className="grid gap-3">
            <p><span className="font-semibold">{fila.nom}</span> · <span>{formataData(fila.dia)}</span> · {t.colEntrada.toLowerCase()} <span className="hora">{fila.hora_entrada}</span></p>
            <Field etiqueta={ca.fitxa.hora} type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
            <MotiuCamp etiqueta={ca.fitxa.motiu} ajuda={ca.fitxa.motiuAjuda} opcions={ca.motius.crea} valor={motiu} onCanvi={setMotiu} />
            {errForm ? <p role="alert" className="text-[13px] font-semibold text-er-fg">{errForm}</p> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secundari" onClick={() => setFila(null)}>{ca.comu.cancela}</Button>
              <Button carregant={desant} onClick={() => void desa()}>{ca.comu.desa}</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

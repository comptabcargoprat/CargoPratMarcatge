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
import { useEstat } from './estat'
import { MotiuCamp } from './MotiuCamp'
import { TOTS, useFiltreCurs } from './filtreCurs'
import { FranjaCurs } from './FranjaCurs'

type Tipus = 'sense_sortida' | 'sense_marcatge'
type Fila = {
  tipus: Tipus; alumne_id: string; nom: string; curs_id: string | null; dia: string; hora_entrada: string | null
  fitxatge_id: number | null; avis_id: string | null; avis_categoria: string | null; avis_marca: 'ENTRADA' | 'SORTIDA' | null; avis_hora: string | null
}
type AvisRes = { id: string; alumne_id: string; data: string; categoria: string; marca_indicada: 'ENTRADA' | 'SORTIDA' | null; hora_indicada: string | null }

const t = ca.incidencies
const clauFila = (f: Fila) => `${f.tipus}:${f.fitxatge_id ?? f.avis_id}`

/**
 * F4 · Incidències de Marcatge (DEC-110, DEC-130): casos de dies passats que es corregeixen afegint marques.
 * Totes es gestionen igual: botó d'acció → hora(es) + motiu → la marca queda enllaçada a l'avís i la incidència desapareix.
 */
export default function Incidencies() {
  const { cursos, carregat } = useCursos()
  const avisa = useToast()
  const { filtre, setFiltre, nom: nomFiltre } = useFiltreCurs('sensesortida')
  const [tipusF, setTipusF] = useEstat<'tots' | Tipus>('incidencies.tipus', 'tots')
  const [files, setFiles] = useState<Fila[] | null>(null)
  const [params, setParams] = useSearchParams()
  const alumneF = params.get('alumne')
  const [avisos, setAvisos] = useState<AvisRes[]>([])
  const [error, setError] = useState('')

  const [fila, setFila] = useState<Fila | null>(null)
  const [entrada, setEntrada] = useState('')
  const [hora, setHora] = useState('')
  const [motiu, setMotiu] = useState('')
  const [avisId, setAvisId] = useState<string | null>(null)
  const [errForm, setErrForm] = useState('')
  const [desant, setDesant] = useState(false)

  const nomCurs = useMemo(() => Object.fromEntries(cursos.map((c) => [c.id, c.nom])), [cursos])

  const carrega = useCallback(async () => {
    try {
      const f = await rpcFormador<Fila[]>('f_incidencies', { p_curs: filtre === TOTS ? null : filtre })
      let av: AvisRes[] = []
      const senseSortida = f.filter((x) => x.tipus === 'sense_sortida')
      if (senseSortida.length > 0) {
        // L'avís és un afegit: si no es pot llegir, la llista es mostra igualment
        const r = await supabase.from('avisos').select('id,alumne_id,data,categoria,marca_indicada,hora_indicada')
          .in('alumne_id', [...new Set(senseSortida.map((x) => x.alumne_id))]).in('data', [...new Set(senseSortida.map((x) => x.dia))])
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

  // Sense sortida: si l'alumne ha avisat d'aquest dia, es prefereix l'avís que indica una sortida
  const avisDe = (f: Fila) => {
    const llista = avisos.filter((a) => a.alumne_id === f.alumne_id && a.data === f.dia)
    return llista.find((a) => a.marca_indicada === 'SORTIDA') ?? llista[0]
  }
  const categoria = (c: string | null) => (c ? ca.alumne.categories[c] ?? c : '')

  const obre = (f: Fila) => {
    const curs = cursos.find((c) => c.id === f.curs_id)
    setFila(f)
    setErrForm('')
    if (f.tipus === 'sense_sortida') {
      const a = avisDe(f)
      setAvisId(a?.id ?? null)
      setHora(a?.marca_indicada === 'SORTIDA' && a.hora_indicada ? hhmm(a.hora_indicada) : curs ? hhmm(curs.hora_fi) : '')
      setMotiu(a ? ca.fitxa.motiuAvis : t.motiuDefecte)
    } else {
      setAvisId(f.avis_id)
      setEntrada(f.avis_marca === 'ENTRADA' && f.avis_hora ? hhmm(f.avis_hora) : curs ? hhmm(curs.hora_inici) : '')
      setHora(f.avis_marca === 'SORTIDA' && f.avis_hora ? hhmm(f.avis_hora) : curs ? hhmm(curs.hora_fi) : '')
      setMotiu(ca.fitxa.motiuAvis)
    }
  }

  const desa = async () => {
    if (!fila) return
    const senseSortida = fila.tipus === 'sense_sortida'
    const horaEntrada = senseSortida ? (fila.hora_entrada ?? '') : entrada
    if (!senseSortida && !/^\d{2}:\d{2}$/.test(entrada)) return setErrForm(t.entradaFalta)
    if (senseSortida && !/^\d{2}:\d{2}$/.test(hora)) return setErrForm(ca.fitxa.horaObligatoria)
    if (!senseSortida && hora && !/^\d{2}:\d{2}$/.test(hora)) return setErrForm(ca.fitxa.horaObligatoria)
    if (hora && hora <= horaEntrada) return setErrForm(t.horaPosterior(horaEntrada))
    if (motiu.trim().length < 3) return setErrForm(ca.fitxa.motiuObligatori)
    setDesant(true)
    setErrForm('')
    let entradaFeta = false
    try {
      if (!senseSortida) {
        await rpcFormador('f_fitxatge_crear', { p_alumne: fila.alumne_id, p_tipus: 'ENTRADA', p_moment: momentMadrid(fila.dia, entrada), p_motiu: motiu.trim(), p_avis: avisId })
        entradaFeta = true
      }
      if (hora) {
        await rpcFormador('f_fitxatge_crear', { p_alumne: fila.alumne_id, p_tipus: 'SORTIDA', p_moment: momentMadrid(fila.dia, hora), p_motiu: motiu.trim(), p_avis: avisId })
      }
      avisa('ok', senseSortida ? t.afegidaSortida : t.afegidesMarques)
      setFila(null)
      await carrega()
    } catch (e) {
      if (entradaFeta) {
        // L'entrada ja hi és: la incidència passa a «sense sortida» i es pot acabar des de la llista
        avisa('er', `${t.parcial} ${missatge(e, ca.comu.errorGeneric)}`)
        setFila(null)
        await carrega()
      } else {
        setErrForm(missatge(e, ca.comu.errorGeneric))
      }
    } finally {
      setDesant(false)
    }
  }

  const llista = (files ?? []).filter((f) => (!alumneF || f.alumne_id === alumneF) && (tipusF === 'tots' || f.tipus === tipusF))
  const nomTipus = (x: Tipus) => (x === 'sense_sortida' ? t.tipusSenseSortida : t.tipusSenseMarcatge)

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.titol}</h1>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Select etiqueta={t.filtreTipus} value={tipusF} onChange={(e) => setTipusF(e.target.value as 'tots' | Tipus)} className="w-full sm:w-56">
            <option value="tots">{t.totsTipus}</option>
            <option value="sense_sortida">{t.tipusSenseSortida}</option>
            <option value="sense_marcatge">{t.tipusSenseMarcatge}</option>
          </Select>
          <Select etiqueta={ca.alumnes.filtreCurs} value={filtre} onChange={(e) => setFiltre(e.target.value)} className="w-full sm:w-72">
            <option value={TOTS}>{ca.alumnes.totsCursos}</option>
            {cursos.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </Select>
        </div>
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
        <DataTable imprimible={{ titol: ca.impressio.titols.incidencies }}
          files={llista}
          id={clauFila}
          columnes={[
            { clau: 'nom', titol: t.colAlumne, valor: (f) => f.nom, cel: (f) => <Link to={`/formador/alumnes/${f.alumne_id}`} className="font-semibold text-enllac underline">{f.nom}</Link> },
            { clau: 'curs', titol: t.colCurs, valor: (f) => (f.curs_id ? nomCurs[f.curs_id] ?? '' : ca.alumnes.senseCurs), cel: (f) => (f.curs_id ? nomCurs[f.curs_id] ?? '—' : <Badge to="ne">{ca.alumnes.senseCurs}</Badge>) },
            { clau: 'dia', titol: t.colDia, valor: (f) => formataData(f.dia), ordre: (f) => f.dia, cel: (f) => <span className="first-letter:uppercase">{formataData(f.dia)}</span> },
            { clau: 'tipus', titol: t.colTipus, valor: (f) => nomTipus(f.tipus), cel: (f) => <Badge to={f.tipus === 'sense_sortida' ? 'pe' : 'av'}>{nomTipus(f.tipus)}</Badge> },
            {
              clau: 'detall', titol: t.colDetall,
              valor: (f) => {
                if (f.tipus === 'sense_marcatge') return t.detallAvis(categoria(f.avis_categoria), f.avis_marca, f.avis_hora ? hhmm(f.avis_hora) : null)
                const a = avisDe(f)
                return `${t.detallEntrada(f.hora_entrada ?? '')}${a ? ` · ${categoria(a.categoria)}${a.marca_indicada === 'SORTIDA' && a.hora_indicada ? ` ${hhmm(a.hora_indicada)}` : ''}` : ''}`
              },
              cel: (f) => {
                if (f.tipus === 'sense_marcatge') {
                  return (
                    <span className="inline-flex flex-wrap items-center gap-1">
                      <Badge to="pe">{categoria(f.avis_categoria)}</Badge>
                      {f.avis_marca && f.avis_hora ? <span className="hora text-[13px]">{f.avis_marca === 'SORTIDA' ? 'S' : 'E'} {hhmm(f.avis_hora)}</span> : null}
                    </span>
                  )
                }
                const a = avisDe(f)
                return (
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <span className="hora">{t.detallEntrada(f.hora_entrada ?? '')}</span>
                    {a ? <Badge to="pe">{categoria(a.categoria)}</Badge> : null}
                    {a?.marca_indicada === 'SORTIDA' && a.hora_indicada ? <span className="hora text-[13px]">{hhmm(a.hora_indicada)}</span> : null}
                  </span>
                )
              },
            },
            { clau: 'accio', titol: t.colAccio, dreta: true, cel: (f) => <Button mida="petit" onClick={() => obre(f)}>{f.tipus === 'sense_sortida' ? t.afegeixSortida : t.afegeixMarques}</Button> },
          ]}
        />
      ) : null}

      <Modal obert={fila !== null} titol={fila?.tipus === 'sense_marcatge' ? t.afegeixMarques : t.afegeixSortida} onTanca={() => setFila(null)}>
        {fila ? (
          <div className="grid gap-3">
            <p>
              <span className="font-semibold">{fila.nom}</span> · <span>{formataData(fila.dia)}</span>
              {fila.tipus === 'sense_sortida' ? <> · {t.detallEntrada(fila.hora_entrada ?? '').toLowerCase()}</> : null}
            </p>
            {fila.tipus === 'sense_marcatge' ? <Field etiqueta={t.entrada} type="time" value={entrada} onChange={(e) => setEntrada(e.target.value)} /> : null}
            <Field
              etiqueta={fila.tipus === 'sense_marcatge' ? t.sortidaOpcional : t.sortida}
              ajuda={fila.tipus === 'sense_marcatge' ? t.sortidaAjuda : undefined}
              type="time" value={hora} onChange={(e) => setHora(e.target.value)}
            />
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

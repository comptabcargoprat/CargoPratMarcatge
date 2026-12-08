import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { avuiIso, sumaDies } from '../lib/dates'
import { data as formataData } from '../lib/format'
import { Badge, Button, Card, DataTable, Empty, ErrorState, Icona, Spinner } from '../ui'
import { BotoCalendari } from '../ui/CampData'
import { AvuiGrafics, AvuiResum } from './AvuiGuia'
import { missatge } from './calTipus'
import { useCursos } from './Cursos'

type Fila = {
  alumne_id: string; nom: string; estat: 'dins' | 'sortit' | 'sense_marca'
  primera_entrada: string | null; darrera_marca: string | null
  a_la_xarxa: boolean | null; origen: string | null; avisos_avui: number; sense_sortida_pendents: number
  equip: string | null; avisos_nous: number
}
type DiaInfo = { lectiu: boolean; tipus: string; motiu: string }

const t = ca.formador.avuiPantalla
const REFRESC_MS = 30_000

export default function Avui() {
  const { curs, carregat } = useCursos()
  const cursId = curs?.id ?? ''
  const [files, setFiles] = useState<Fila[] | null>(null)
  const [error, setError] = useState('')
  const [actualitzat, setActualitzat] = useState('')
  const [dia, setDia] = useState(avuiIso())
  const [diaInfo, setDiaInfo] = useState<DiaInfo | null>(null)
  const esAvui = dia === avuiIso()

  const carrega = useCallback(async () => {
    try {
      const [f, inf] = await Promise.all([
        cursId ? rpcFormador<Fila[]>('f_avui', { p_curs: cursId, p_data: dia }) : Promise.resolve([] as Fila[]),
        // La informació del dia és un afegit: si falla, la llista es mostra igualment
        cursId ? rpcFormador<DiaInfo>('f_dia_info', { p_curs: cursId, p_data: dia }).catch(() => null) : Promise.resolve(null),
      ])
      setFiles(f)
      setDiaInfo(inf)
      setError('')
      setActualitzat(new Date().toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit' }))
    } catch (e) {
      setError(missatge(e, ca.comu.errorGeneric))
    }
  }, [cursId, dia])

  useEffect(() => {
    if (!carregat) return
    void carrega()
    // Només s'actualitza sol quan es mira el dia d'avui
    if (!esAvui) return
    const id = window.setInterval(() => void carrega(), REFRESC_MS)
    return () => window.clearInterval(id)
  }, [carregat, carrega, esAvui])

  const vaA = (d: string) => {
    const avui = avuiIso()
    setFiles(null)
    setDia(d && d <= avui ? d : avui)
  }

  if (!carregat || (!files && !error)) return <Spinner etiqueta={ca.comu.carregant} />
  if (error && !files) return <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} />
  if (!curs) return <Empty titol={t.senseCurs} text={t.senseCursText} />

  const llista = files ?? []
  const pendents = llista.reduce((n, f) => n + (f.sense_sortida_pendents > 0 ? 1 : 0), 0)
  const entradesPendents = llista.reduce((n, f) => n + f.sense_sortida_pendents, 0)
  const estatText = (f: Fila) => (f.estat === 'dins' ? (esAvui ? t.dins : t.senseSortidaDia) : f.estat === 'sortit' ? t.sortit : t.senseMarca)
  const lloc = (f: Fila) => (f.estat === 'sense_marca' || f.a_la_xarxa === null ? '' : f.a_la_xarxa ? t.alCentre : t.fora)

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-2xl font-bold">{t.titol}</h1>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t.dia}>
          <Button variant="secundari" mida="petit" aria-label={t.diaAnterior} onClick={() => vaA(sumaDies(dia, -1))}><Icona nom="esquerra" className="h-4 w-4" /></Button>
          <Button variant="secundari" mida="petit" disabled={esAvui} onClick={() => vaA(avuiIso())}>{t.avuiEtiqueta}</Button>
          <Button variant="secundari" mida="petit" aria-label={t.diaSeguent} disabled={esAvui} onClick={() => vaA(sumaDies(dia, 1))}><Icona nom="dreta" className="h-4 w-4" /></Button>
          <BotoCalendari mida="petit" valor={dia} max={avuiIso()} etiqueta={`${t.dia}: ${ca.comu.obreCalendari}`} onTria={vaA} />
          {!esAvui ? <span className="ml-1 text-[13px] font-semibold text-text2 first-letter:uppercase">{formataData(dia)}</span> : null}
        </div>
        <div className="ml-auto flex items-center gap-3">
          {actualitzat ? <span className="text-[13px] text-text2">{t.actualitzat(actualitzat)}</span> : null}
          <Button variant="secundari" mida="petit" onClick={() => void carrega()}>{t.actualitza}</Button>
        </div>
      </div>
      {error ? <p role="alert" className="text-sm text-er-fg">{t.errorRefresc}</p> : null}

      {pendents > 0 ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-er-vora bg-er-bg">
          <Badge to="er">{t.senseSortidaAvis(pendents, entradesPendents)}</Badge>
          <Link to="../incidencies" className="font-semibold underline">{t.senseSortidaVes}</Link>
        </Card>
      ) : null}

      {diaInfo && !diaInfo.lectiu ? (
        <Card className="border-av-vora bg-av-bg text-av-fg"><p className="font-semibold">{t.diaNoLectiu(diaInfo.motiu)}</p></Card>
      ) : null}

      <AvuiResum llista={llista} curs={curs} dia={dia} esAvui={esAvui} />

      {llista.length === 0 ? (
        <Empty titol={t.buit} text={t.buitText} />
      ) : (
        <DataTable imprimible={{ titol: ca.impressio.titols.avui }}
          files={llista} id={(f) => f.alumne_id} etiqueta={t.titol}
          columnes={[
            { clau: 'nom', titol: t.colNom, valor: (f) => f.nom, cel: (f) => <Link to={`/formador/alumnes/${f.alumne_id}`} className="font-semibold text-enllac underline">{f.nom}</Link> },
            {
              clau: 'estat', titol: t.colEstat, valor: estatText,
              cel: (f) => f.estat === 'dins'
                ? (esAvui ? <Badge to="ok">{t.dins}</Badge> : <Badge to="pe">{t.senseSortidaDia}</Badge>)
                : f.estat === 'sortit' ? <Badge to="av">{t.sortit}</Badge> : <Badge to="ne">{t.senseMarca}</Badge>,
            },
            { clau: 'entrada', titol: t.colEntrada, valor: (f) => f.primera_entrada, cel: (f) => <span className="hora">{f.primera_entrada ?? '—'}</span> },
            { clau: 'darrera', titol: t.colDarrera, valor: (f) => f.darrera_marca, cel: (f) => <span className="hora">{f.darrera_marca ?? '—'}</span> },
            {
              clau: 'xarxa', titol: t.colXarxa, valor: lloc,
              cel: (f) => f.estat === 'sense_marca' ? '—' : (
                <span>
                  {f.a_la_xarxa === null ? '—' : f.a_la_xarxa ? t.alCentre : t.fora}
                  {f.equip ? <span className="block text-[13px] text-text2">{f.equip}</span> : null}
                </span>
              ),
            },
            {
              clau: 'avisos', titol: t.colAvisos, dreta: true, valor: (f) => f.avisos_avui,
              cel: (f) => f.avisos_avui > 0
                ? <Link to={`/formador/avisos?alumne=${f.alumne_id}&data=${dia}`} aria-label={`${t.avisosVes}: ${f.nom}`} title={f.avisos_nous > 0 ? t.avisNou(f.avisos_nous) : t.avisosVes}><Badge to={f.avisos_nous > 0 ? 'pe' : 'ok'}>{f.avisos_avui}</Badge></Link>
                : <span className="text-text2">0</span>,
            },
            {
              clau: 'ss', titol: t.colSenseSortida, dreta: true, valor: (f) => f.sense_sortida_pendents,
              cel: (f) => f.sense_sortida_pendents > 0
                ? <Link to={`/formador/incidencies?alumne=${f.alumne_id}`} aria-label={`${t.senseSortidaTitle}: ${f.nom}`} title={t.senseSortidaTitle}><Badge to="er">{f.sense_sortida_pendents}</Badge></Link>
                : <span className="text-text2">—</span>,
            },
          ]}
        />
      )}

      <AvuiGrafics llista={llista} />
    </div>
  )
}

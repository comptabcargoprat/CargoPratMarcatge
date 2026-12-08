import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { avuiIso, dataCurta } from '../lib/dates'
import { durada, saldo } from '../lib/format'
import { imprimeixZona } from '../lib/imprimeix'
import { Badge, Button, CampData, DataTable, Empty, ErrorState, Select, Spinner, useToast } from '../ui'
import { InformesGuia } from './GraficsGuia'
import { missatge } from './calTipus'
import { useCursos } from './Cursos'
import { useEstat } from './estat'
import { periodeDe, type Preset } from './periode'

type Tot = {
  dies_lectius: number; dies_assistits: number; faltes: number; faltes_avisades: number; faltes_sense_avis: number
  dies_sense_sortida: number; minuts_esperats: number; minuts_ordinaris: number; saldo_minuts: number
  minuts_ampliats: number; pct_assistencia: number
}
type Fila = { alumne_id: string; nom: string; estat: 'actiu' | 'baixa'; totals: Tot }

const t = ca.informes
/** «Curs de prova» → «CursDeProva» (els noms de fitxer porten punt com a separador, mai guió baix). */
const camel = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean).map((x) => x[0].toUpperCase() + x.slice(1)).join('')

const csvCel = (v: string | number) => {
  const s = String(v)
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** F6 · Informe per curs i període: taula per alumne, exportació CSV i impressió amb capçalera. */
export default function ResumCurs() {
  const { curs, cursId, carregat } = useCursos()
  const avisa = useToast()
  const [preset, setPreset] = useEstat<Preset>('informes.preset', 'curs')
  const [des, setDes] = useEstat<string>('informes.des', '')
  const [fins, setFins] = useEstat<string>('informes.fins', '')
  const [baixes, setBaixes] = useEstat<boolean>('informes.baixes', true)
  const [files, setFiles] = useState<Fila[] | null>(null)
  const [error, setError] = useState('')
  const [periodeCarregat, setPeriodeCarregat] = useState<{ des: string | null; fins: string | null }>({ des: null, fins: null })

  const invertit = preset === 'mida' && des !== '' && fins !== '' && des > fins
  const periode = useMemo(() => periodeDe(preset, des, fins), [preset, des, fins])

  const carrega = useCallback(async () => {
    if (!cursId || invertit) return
    setFiles(null)
    try {
      const r = await rpcFormador<Fila[]>('f_resum_curs', { p_curs: cursId, p_des: periode.des, p_fins: periode.fins })
      setFiles(r)
      setPeriodeCarregat(periode)
      setError('')
    } catch (e) {
      setError(missatge(e, ca.comu.errorGeneric))
    }
  }, [cursId, invertit, periode])

  useEffect(() => {
    void carrega()
  }, [carrega])

  const visibles = useMemo(() => (files ?? []).filter((f) => baixes || f.estat === 'actiu'), [files, baixes])
  const pct = (x: Tot) => (x.dies_lectius === 0 ? null : x.pct_assistencia)

  const textPeriode = periodeCarregat.des || periodeCarregat.fins
    ? t.periodeText(periodeCarregat.des ? dataCurta(periodeCarregat.des) : '…', periodeCarregat.fins ? dataCurta(periodeCarregat.fins) : dataCurta(avuiIso()))
    : t.periodeCurs

  const exportaCsv = () => {
    if (!curs) return
    const cap = t.csvCapcalera.map(csvCel).join(';')
    const linies = visibles.map(({ nom, estat, totals: x }) =>
      [nom, estat === 'actiu' ? t.estatActiu : t.estatBaixa, x.dies_lectius, x.dies_assistits, x.faltes, x.faltes_avisades, x.faltes_sense_avis, x.dies_sense_sortida, x.minuts_esperats, x.minuts_ordinaris, x.saldo_minuts, x.minuts_ampliats, pct(x) ?? '']
        .map(csvCel).join(';'),
    )
    // BOM perquè Excel llegeixi bé els accents; «;» com a separador (Excel en català/castellà)
    const blob = new Blob(['\uFEFF' + [cap, ...linies].join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const nom = ['Informe', camel(curs.nom), periodeCarregat.des ?? 'Inici', periodeCarregat.fins ?? avuiIso()].join('.') + '.csv'
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = nom
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    avisa('ok', t.csvFet)
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-lg font-bold">{ca.generador.pestanyaResum}</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="secundari" disabled={!files || visibles.length === 0} onClick={exportaCsv}>{t.exportaCsv}</Button>
          <Button variant="secundari" disabled={!files || visibles.length === 0} onClick={() => imprimeixZona()}>{t.imprimeix}</Button>
        </div>
      </div>
      <p className="text-text2">{t.ajuda}</p>

      {carregat && !cursId ? <Empty titol={t.titol} text={t.capCurs} /> : (
        <>
          <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select etiqueta={t.periode} value={preset} onChange={(e) => setPreset(e.target.value as Preset)}>
              <option value="curs">{t.pCurs}</option>
              <option value="mes">{t.pMes}</option>
              <option value="mesAnt">{t.pMesAnt}</option>
              <option value="mida">{t.pAMida}</option>
            </Select>
            {preset === 'mida' ? (
              <>
                <CampData etiqueta={t.des} valor={des} onCanvi={setDes} />
                <CampData etiqueta={t.fins} valor={fins} onCanvi={setFins} error={invertit ? t.datesInvertides : undefined} />
              </>
            ) : null}
          </div>
          <label className="inline-flex min-h-11 items-center gap-2 text-[15px]">
            <input type="checkbox" checked={baixes} onChange={(e) => setBaixes(e.target.checked)} className="size-5" />
            {t.baixes}
          </label>

          {error && !files ? <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} /> : null}
          {!files && !error && !invertit ? <Spinner etiqueta={ca.comu.carregant} /> : null}
          {files && visibles.length === 0 ? <Empty titol={t.cap} text={t.capText} /> : null}
          {files && visibles.length > 0 ? (
            <>
              <InformesGuia files={visibles} />
              <DataTable
                files={visibles}
                id={(f) => f.alumne_id}
                columnes={[
                  {
                    clau: 'nom', titol: t.colAlumne, valor: (f) => f.nom,
                    cel: (f) => (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <Link to={`/formador/alumnes/${f.alumne_id}`} className="font-semibold text-enllac underline">{f.nom}</Link>
                        {f.estat === 'baixa' ? <Badge to="ne">{t.baixa}</Badge> : null}
                      </span>
                    ),
                  },
                  { clau: 'esp', titol: t.colEsperades, valor: (f) => durada(f.totals.minuts_esperats), ordre: (f) => f.totals.minuts_esperats, cel: (f) => <span className="hora">{durada(f.totals.minuts_esperats)}</span> },
                  { clau: 'fet', titol: t.colFetes, valor: (f) => durada(f.totals.minuts_ordinaris), ordre: (f) => f.totals.minuts_ordinaris, cel: (f) => <span className="hora">{durada(f.totals.minuts_ordinaris)}</span> },
                  { clau: 'sal', titol: t.colSaldo, valor: (f) => saldo(f.totals.saldo_minuts), ordre: (f) => f.totals.saldo_minuts, cel: (f) => <span className="hora">{saldo(f.totals.saldo_minuts)}</span> },
                  { clau: 'amp', titol: t.colAmpliades, valor: (f) => durada(f.totals.minuts_ampliats), ordre: (f) => f.totals.minuts_ampliats, cel: (f) => <span className="hora">{durada(f.totals.minuts_ampliats)}</span> },
                  { clau: 'pct', titol: t.colAssist, valor: (f) => { const p = pct(f.totals); return p === null ? t.senseSessions : `${p}%` }, ordre: (f) => pct(f.totals), cel: (f) => { const p = pct(f.totals); return <span className="hora">{p === null ? t.senseSessions : `${p}%`}</span> } },
                  { clau: 'dies', titol: t.colDies, valor: (f) => `${f.totals.dies_assistits}/${f.totals.dies_lectius}`, ordre: (f) => f.totals.dies_assistits, cel: (f) => <span className="hora">{f.totals.dies_assistits}/{f.totals.dies_lectius}</span> },
                  {
                    clau: 'falt', titol: t.colFaltes, valor: (f) => f.totals.faltes,
                    cel: (f) => f.totals.faltes === 0
                      ? <span className="hora">0</span>
                      : <span><span className="hora font-semibold">{f.totals.faltes}</span> <span className="text-[13px] text-text2">({f.totals.faltes_avisades} {t.colAvisades.toLowerCase()})</span></span>,
                  },
                  { clau: 'ss', titol: t.colSenseSortida, valor: (f) => f.totals.dies_sense_sortida, cel: (f) => (f.totals.dies_sense_sortida > 0 ? <Badge to="pe">{f.totals.dies_sense_sortida}</Badge> : <span className="hora">0</span>) },
                ]}
              />
              <p className="text-[13px] text-text2">{t.ampliadesNota}</p>
            </>
          ) : null}

          {/* Full imprimible (viu fora de la taula perquè només es vegi aquesta zona en imprimir) */}
          {files && visibles.length > 0 && curs ? (
            <div className="zona-impressio llista informe" aria-hidden="true">
              <img src={`${import.meta.env.BASE_URL}logo.png`} alt={ca.comu.logoAlt} className="logo-informe" onError={(e) => { e.currentTarget.style.display = 'none' }} />
              <h1 className="text-2xl font-bold">{t.capcalera(curs.nom)}</h1>
              <p>{textPeriode} · {t.generat(dataCurta(avuiIso()))}</p>
              <table>
                <thead>
                  <tr>
                    <th>{t.colAlumne}</th><th>{t.colEsperades}</th><th>{t.colFetes}</th><th>{t.colSaldo}</th><th>{t.colAmpliades}</th>
                    <th>{t.colAssist}</th><th>{t.colDies}</th><th>{t.colFaltes}</th><th>{t.colAvisades}</th><th>{t.colSenseSortida}</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map(({ alumne_id, nom, estat, totals: x }) => (
                    <tr key={alumne_id}>
                      <td>{nom}{estat === 'baixa' ? ` (${t.baixa.toLowerCase()})` : ''}</td>
                      <td>{durada(x.minuts_esperats)}</td><td>{durada(x.minuts_ordinaris)}</td><td>{saldo(x.saldo_minuts)}</td><td>{durada(x.minuts_ampliats)}</td>
                      <td>{pct(x) === null ? t.senseSessions : `${pct(x)}%`}</td><td>{x.dies_assistits}/{x.dies_lectius}</td>
                      <td>{x.faltes}</td><td>{x.faltes_avisades}</td><td>{x.dies_sense_sortida}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>{t.ampliadesNota}</p>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}

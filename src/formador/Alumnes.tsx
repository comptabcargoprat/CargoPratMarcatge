import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { avuiIso, dataCurta } from '../lib/dates'
import { saldo } from '../lib/format'
import { imprimeixZona } from '../lib/imprimeix'
import { supabase } from '../lib/supabase'
import type { NomIcona } from '../ui/Icona'
import { Badge, Button, CampData, DataTable, Empty, ErrorState, Field, Icona, Modal, Select, Spinner, Tabs, useToast } from '../ui'
import { missatge } from './calTipus'
import { AvisDuplicats, COLS_ALUMNE, SelectCurs, type Alumne, type Duplicat } from './AlumneForms'
import { useCursos, type Curs } from './Cursos'
import { useEstat } from './estat'
import { CAP, TOTS, useFiltreCurs } from './filtreCurs'
import { FranjaCurs } from './FranjaCurs'

type Resum = { pct_assistencia: number; saldo_minuts: number; dies_lectius: number; dies_assistits: number }
type Creat = { id: string; num: number; nom: string; pin: string; pin_origen?: 'numero' | 'aleatori' | 'aleatori_conflicte' }
type Rebutjat = { linia: number; nom: string; motiu: string }
type Resultat = { creats: Creat[]; rebutjats: Rebutjat[]; cursNom: string }

type TonIcona = 'ok' | 'er' | 'ne' | 'in' | 'av' | 'off'
/** Icona d'estat de la taula: de color si el cas es dona, deshabilitada (gris) si no. La forma i el text alternatiu diuen el mateix que el color. */
function IconaEstat({ icona, to, titol, n }: { icona: NomIcona; to: TonIcona; titol: string; n?: number }) {
  return (
    <span className="cp-ie" data-to={to} role="img" aria-label={titol} title={titol}>
      <Icona nom={icona} className="h-[18px] w-[18px]" />
      {n ? <span className="cp-ie-n" aria-hidden="true">{n}</span> : null}
    </span>
  )
}
const estatText = (a: Alumne) => (a.estat === 'actiu' ? ca.alumnes.iconaActiu : a.sense_acces ? ca.alumnes.iconaBaixaSenseAcces : ca.alumnes.iconaBaixa)

// F2 · Alumnes: viuen independentment del curs. El selector de dalt filtra i serveix d'assignació per defecte.
export default function Alumnes() {
  const { cursos, carregat } = useCursos()
  const t = ca.alumnes
  // Per defecte segueix el curs actiu de la consola; també es pot veure «Tots els cursos» o «Sense curs»
  const { filtre: filtreCurs, setFiltre: setFiltreCurs, nom: nomFiltre } = useFiltreCurs('alumnes', true)
  const [llista, setLlista] = useState<Alumne[] | null>(null)
  const [resums, setResums] = useState<Record<string, Resum>>({})
  const [error, setError] = useState('')
  const [filtre, setFiltre] = useEstat('alumnes.filtre', 'actius')
  const [alta, setAlta] = useState<'llista' | 'un' | null>(null)
  const [resultat, setResultat] = useState<Resultat | null>(null)
  const [disp, setDisp] = useState<Record<string, number>>({})
  const [avisosP, setAvisosP] = useState<Record<string, number>>({})

  const nomCurs = useMemo(() => Object.fromEntries(cursos.map((c) => [c.id, c.nom])), [cursos])

  const carrega = useCallback(async () => {
    let q = supabase.from('alumnes').select(COLS_ALUMNE).order('nom')
    if (filtreCurs === CAP) q = q.is('curs_id', null)
    else if (filtreCurs !== TOTS) q = q.eq('curs_id', filtreCurs)
    const r = await q
    if (r.error) return setError(r.error.message)
    setError('')
    setLlista(r.data as Alumne[])
    // Icones d'estat de la taula (dispositius vinculats i avisos pendents): són un afegit, si fallen la llista es mostra igualment
    const [dp, av] = await Promise.all([
      supabase.from('dispositius').select('alumne_id').eq('estat', 'actiu'),
      supabase.from('avisos').select('alumne_id').eq('estat', 'nou'),
    ])
    const compta = (rows: { alumne_id: string }[] | null) => {
      const m: Record<string, number> = {}
      for (const x of rows ?? []) m[x.alumne_id] = (m[x.alumne_id] ?? 0) + 1
      return m
    }
    setDisp(dp.error ? {} : compta(dp.data as { alumne_id: string }[]))
    setAvisosP(av.error ? {} : compta(av.data as { alumne_id: string }[]))
    // Totals només d'un curs concret; són un afegit: si fallen, la llista es mostra igualment
    if (filtreCurs === TOTS || filtreCurs === CAP) return setResums({})
    try {
      const rows = await rpcFormador<{ alumne_id: string; totals: Resum }[]>('f_resum_curs', { p_curs: filtreCurs })
      setResums(Object.fromEntries(rows.map((x) => [x.alumne_id, x.totals])))
    } catch {
      setResums({})
    }
  }, [filtreCurs])

  useEffect(() => {
    setLlista(null)
    void carrega()
  }, [carrega])

  const visibles = useMemo(() => {
    return (llista ?? []).filter((a) => filtre === 'tots' || (filtre === 'actius' ? a.estat === 'actiu' : a.estat === 'baixa'))
  }, [llista, filtre])

  if (!carregat) return <Spinner etiqueta={ca.comu.carregant} />
  if (error) return <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} />

  const cursInicialAlta = filtreCurs === TOTS || filtreCurs === CAP ? '' : filtreCurs
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.titol}</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="secundari" onClick={() => setAlta('llista')}>{t.importa}</Button>
          <Button onClick={() => setAlta('un')}>{t.nou}</Button>
        </div>
      </div>

      <FranjaCurs nom={nomFiltre} camps={[{ etiqueta: ca.formador.guia.resumAlumnesTotal, valor: <span className="hora">{visibles.length}</span> }]} />

      <div className="flex flex-wrap items-end gap-3">
        <Select etiqueta={t.filtreCurs} value={filtreCurs} onChange={(e) => setFiltreCurs(e.target.value)} className="w-full sm:w-72">
          <option value={TOTS}>{t.totsCursos}</option>
          {cursos.map((c) => <option key={c.id} value={c.id}>{c.nom}{c.actiu ? '' : ' (inactiu)'}</option>)}
          <option value={CAP}>{t.senseCurs}</option>
        </Select>
        <div className="overflow-x-auto" aria-label={t.filtre}>
          <Tabs
            pestanyes={[{ id: 'actius', etiqueta: t.actius }, { id: 'baixes', etiqueta: t.baixes }, { id: 'tots', etiqueta: t.tots }]}
            actiu={filtre}
            onCanvi={setFiltre}
          />
        </div>
      </div>

      {!llista ? (
        <Spinner etiqueta={ca.comu.carregant} />
      ) : llista.length === 0 ? (
        <Empty titol={t.buit} text={t.buitText} accio={<Button onClick={() => setAlta('llista')}>{t.importa}</Button>} />
      ) : visibles.length === 0 ? (
        <Empty titol={t.sensePerFiltre} />
      ) : (
        <>
          <DataTable imprimible={{ titol: ca.impressio.titols.alumnes }}
            files={visibles}
            id={(a) => a.id}
            columnes={[
              { clau: 'num', titol: t.colNum, valor: (a) => a.num, cel: (a) => <span className="hora">#{a.num}</span> },
              {
                clau: 'nom', titol: t.colNom, valor: (a) => a.nom,
                cel: (a) => (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <Link to={`/formador/alumnes/${a.id}`} className="font-semibold text-enllac underline">{a.nom}</Link>
                    {a.curs_id && !a.data_inici ? <Badge to="av">{t.sensInici}</Badge> : null}
                  </span>
                ),
              },
              { clau: 'curs', titol: t.colCurs, valor: (a) => (a.curs_id ? nomCurs[a.curs_id] ?? '' : t.senseCurs), cel: (a) => (a.curs_id ? nomCurs[a.curs_id] ?? '—' : <Badge to="ne">{t.senseCurs}</Badge>) },
              {
                clau: 'estat', titol: t.colEstat, valor: (a) => estatText(a),
                cel: (a) => <IconaEstat icona={a.estat === 'actiu' ? 'assistit' : 'absent'} to={a.estat === 'actiu' ? 'ok' : a.sense_acces ? 'er' : 'ne'} titol={estatText(a)} />,
              },
              {
                clau: 'disp', titol: t.colDisp, valor: (a) => (disp[a.id] ? t.iconaDispSi(disp[a.id]) : t.iconaDispNo), ordre: (a) => disp[a.id] ?? 0,
                cel: (a) => <IconaEstat icona={disp[a.id] ? 'mobil' : 'mobilNo'} to={disp[a.id] ? 'in' : 'off'} n={disp[a.id] > 1 ? disp[a.id] : undefined} titol={disp[a.id] ? t.iconaDispSi(disp[a.id]) : t.iconaDispNo} />,
              },
              {
                clau: 'avisos', titol: t.colAvisos, valor: (a) => (avisosP[a.id] ? t.iconaAvisosN(avisosP[a.id]) : t.iconaAvisosCap), ordre: (a) => avisosP[a.id] ?? 0,
                cel: (a) => <IconaEstat icona="avisos" to={avisosP[a.id] ? 'av' : 'off'} n={avisosP[a.id] || undefined} titol={avisosP[a.id] ? t.iconaAvisosN(avisosP[a.id]) : t.iconaAvisosCap} />,
              },
              { clau: 'assist', titol: t.colAssist, valor: (a) => (resums[a.id] && resums[a.id].dies_lectius > 0 ? `${resums[a.id].pct_assistencia} %` : ''), ordre: (a) => (resums[a.id] && resums[a.id].dies_lectius > 0 ? resums[a.id].pct_assistencia : null), cel: (a) => (resums[a.id] && resums[a.id].dies_lectius > 0 ? <span title={`${resums[a.id].dies_assistits}/${resums[a.id].dies_lectius}`}>{resums[a.id].pct_assistencia} %</span> : '—') },
              { clau: 'saldo', titol: t.colSaldo, valor: (a) => (resums[a.id] ? saldo(resums[a.id].saldo_minuts) : ''), ordre: (a) => (resums[a.id] ? resums[a.id].saldo_minuts : null), cel: (a) => (resums[a.id] ? <span className="hora">{saldo(resums[a.id].saldo_minuts)}</span> : '—') },
              {
                clau: 'fitxa', titol: t.colFitxa, dreta: true,
                cel: (a) => <Link to={`/formador/alumnes/${a.id}`} className="inline-flex items-center gap-1 font-semibold text-enllac underline" aria-label={`${t.obreFitxa}: ${a.nom}`}>{t.gestiona}<Icona nom="dreta" className="h-3.5 w-3.5" /></Link>,
              },
            ]}
          />
          {filtreCurs === TOTS || filtreCurs === CAP ? <p className="text-[13px] text-text2">{t.resumNomesCurs}</p> : null}
        </>
      )}

      <Modal obert={alta !== null} titol={alta === 'un' ? t.altaTitol : t.impTitol} onTanca={() => setAlta(null)}>
        {alta ? (
          <FormAlta
            mode={alta}
            cursos={cursos}
            cursInicial={cursInicialAlta}
            onTanca={() => setAlta(null)}
            onFet={(r, cursNom) => {
              setAlta(null)
              setResultat({ ...r, cursNom })
              void carrega()
            }}
          />
        ) : null}
      </Modal>

      <Modal obert={resultat !== null} titol={t.resTitol} onTanca={() => setResultat(null)}>
        {resultat ? <Resultats r={resultat} onTanca={() => setResultat(null)} /> : null}
      </Modal>

      {/* Full imprimible: viu fora del modal perquè només es vegi aquesta zona en imprimir */}
      {resultat && resultat.creats.length > 0 ? (
        <div className="zona-impressio llista" aria-hidden="true">
          <h1 className="text-2xl font-bold">{t.resCapitol(resultat.cursNom || t.resSenseCurs, dataCurta(avuiIso()))}</h1>
          <p>{t.resNota}</p>
          <table>
            <thead><tr><th>{t.resNum}</th><th>{t.resNom}</th><th>{t.resPin}</th></tr></thead>
            <tbody>
              {resultat.creats.map((c) => <tr key={c.id}><td>{c.num}</td><td>{c.nom}</td><td className="pin">{c.pin}</td></tr>)}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  )
}

function FormAlta({ mode, cursos, cursInicial, onTanca, onFet }: {
  mode: 'llista' | 'un'; cursos: Curs[]; cursInicial: string; onTanca: () => void; onFet: (r: { creats: Creat[]; rebutjats: Rebutjat[] }, cursNom: string) => void
}) {
  const t = ca.alumnes
  const [text, setText] = useState('')
  const [cursSel, setCursSel] = useState(cursInicial)
  const [ini, setIni] = useState('')
  const iniTocat = useRef(false)
  const [proposta, setProposta] = useState<'' | 'si' | 'no'>('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [desant, setDesant] = useState(false)
  const [dups, setDups] = useState<Duplicat[] | null>(null)

  // La data d'inici es proposa sola: primer dia lectiu del curs (o d'avui si el curs ja ha començat)
  useEffect(() => {
    let cancelat = false
    if (!cursSel) {
      setProposta('')
      return
    }
    rpcFormador<string | null>('f_primer_dia_lectiu', { p_curs: cursSel })
      .then((d) => {
        if (cancelat) return
        setProposta(d ? 'si' : 'no')
        if (d && !iniTocat.current) setIni(d)
      })
      .catch(() => { if (!cancelat) setProposta('no') })
    return () => { cancelat = true }
  }, [cursSel])

  const envia = async (forcar: boolean) => {
    const e: Record<string, string> = {}
    const noms = mode === 'un' ? text.replace(/\s+/g, ' ').trim() : text.trim()
    if (!noms) e.text = t.impNomFalta
    if (cursSel && !ini) e.ini = t.impIniciFalta
    setErrors(e)
    if (Object.keys(e).length) return
    setDesant(true)
    try {
      if (!forcar) {
        const d = await rpcFormador<Duplicat[]>('f_alumnes_duplicats', { p_text: noms })
        if (d.length > 0) {
          setDups(d)
          setDesant(false)
          return
        }
      }
      const r = await rpcFormador<{ creats: Creat[]; rebutjats: Rebutjat[] }>('f_alumnes_importar', { p_curs: cursSel || null, p_text: noms, p_data_inici: cursSel ? ini : null })
      onFet(r, cursos.find((c) => c.id === cursSel)?.nom ?? '')
      return
    } catch (er) {
      setErrors({ general: missatge(er, ca.comu.errorGeneric) })
    }
    setDesant(false)
  }

  if (dups) {
    return (
      <div className="grid gap-4">
        <AvisDuplicats dups={dups} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secundari" onClick={() => setDups(null)}>{t.dupEnrere}</Button>
          <Button carregant={desant} onClick={() => void envia(true)}>{t.dupCrea}</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="grid gap-4">
      {errors.general ? <p role="alert" className="rounded-xl border border-er-vora bg-er-bg p-3 font-semibold text-er-fg">{errors.general}</p> : null}
      <p className="text-text2">{mode === 'llista' ? t.impText : t.impCursAjuda}</p>
      {mode === 'llista' ? (
        <div>
          <label htmlFor="imp-text" className="mb-1 block text-[15px] font-semibold">{t.impLlista}</label>
          <textarea
            id="imp-text"
            rows={8}
            className={`w-full rounded-xl border bg-fons p-3 text-[16px] text-text ${errors.text ? 'border-er-vora' : 'border-vora'}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={errors.text ? true : undefined}
          />
          {errors.text ? <p className="mt-1 text-[13px] font-semibold text-er-fg">{errors.text}</p> : null}
        </div>
      ) : (
        <Field etiqueta={t.impNom} value={text} maxLength={120} error={errors.text} onChange={(e) => setText(e.target.value)} />
      )}
      <SelectCurs etiqueta={t.impCurs} valor={cursSel} cursos={cursos} onCanvi={(v) => { iniTocat.current = false; setIni(''); setCursSel(v) }} ajuda={mode === 'llista' ? t.impCursAjuda : undefined} />
      {cursSel ? (
        <CampData
          etiqueta={t.impInici}
          valor={ini}
          ajuda={proposta === 'si' && !iniTocat.current ? t.impIniciProposta : proposta === 'no' ? t.impIniciSenseCal : t.impIniciAjuda}
          error={errors.ini}
          onCanvi={(v) => { iniTocat.current = true; setIni(v) }}
        />
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secundari" onClick={onTanca}>{ca.comu.cancela}</Button>
        <Button carregant={desant} onClick={() => void envia(false)}>{t.impEnvia}</Button>
      </div>
    </div>
  )
}

function Resultats({ r, onTanca }: { r: Resultat; onTanca: () => void }) {
  const t = ca.alumnes
  const avisa = useToast()
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(r.creats.map((c) => `${c.num}\t${c.nom}\t${c.pin}`).join('\n'))
      avisa('ok', t.resCopiat)
    } catch {
      avisa('er', ca.comu.errorGeneric)
    }
  }
  return (
    <div className="grid gap-4">
      {r.creats.length > 0 ? (
        <>
          <p role="status" className="rounded-xl border border-av-vora bg-av-bg p-3 font-semibold text-av-fg">{t.resAvis}</p>
          <p className="font-semibold">{t.resCreats(r.creats.length)}</p>
          <ul className="grid gap-1">
            {r.creats.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-vora bg-targeta px-3 py-2">
                <span><span className="hora text-text2">#{c.num}</span> {c.nom}{c.pin_origen === 'aleatori_conflicte' ? <span className="block text-[13px] text-av-fg">{t.resPinConflicte}</span> : null}</span>
                <span className="hora text-lg font-bold tracking-widest">{c.pin}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {r.rebutjats.length > 0 ? (
        <>
          <p className="font-semibold text-er-fg">{t.resRebutjats(r.rebutjats.length)}</p>
          <ul className="grid gap-1">
            {r.rebutjats.map((x) => (
              <li key={`${x.linia}-${x.nom}`} className="rounded-xl border border-er-vora bg-er-bg px-3 py-2 text-er-fg">
                <span className="font-semibold">{t.resLinia(x.linia)} · {x.nom}</span>
                <span className="block text-[13px]">{x.motiu}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {r.creats.length > 0 ? (
          <>
            <Button variant="secundari" onClick={() => void copia()}>{t.resCopia}</Button>
            <Button variant="secundari" onClick={() => imprimeixZona()}>{t.resImprimeix}</Button>
          </>
        ) : null}
        <Button onClick={onTanca}>{t.resTanca}</Button>
      </div>
    </div>
  )
}
